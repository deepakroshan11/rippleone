/**
 * Free-tier LLM client with an automatic fallback chain:
 *   1. Google Gemini (AI Studio key)  -> GEMINI_API_KEY
 *   2. Groq (Llama 3.3 70B)           -> GROQ_API_KEY
 *   3. Local Ollama (optional, dev)   -> OLLAMA_BASE_URL
 *
 * Every provider is asked for strict JSON. Output is validated by the caller
 * (zod); on a validation failure we retry once, feeding the error back.
 */

export type LLMProviderName = 'gemini' | 'groq' | 'ollama';

export interface LLMResult<T> {
  data: T;
  provider: LLMProviderName;
  model: string;
}

interface JSONRequest {
  system: string;
  user: string;
  temperature?: number;
}

const GEMINI_MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const GROQ_MODEL = () => process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
const OLLAMA_MODEL = () => process.env.AI_MODEL_NAME || 'qwen3:4b';
const OLLAMA_URL = () => process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
const TIMEOUT_MS = 45_000;

export function configuredProviders(): LLMProviderName[] {
  const list: LLMProviderName[] = [];
  if (process.env.GEMINI_API_KEY) list.push('gemini');
  if (process.env.GROQ_API_KEY) list.push('groq');
  if (process.env.AI_PROVIDER === 'ollama' || process.env.OLLAMA_BASE_URL) list.push('ollama');
  return list;
}

export function modelFor(p: LLMProviderName): string {
  return p === 'gemini' ? GEMINI_MODEL() : p === 'groq' ? GROQ_MODEL() : OLLAMA_MODEL();
}

/** Pull a JSON object out of model text (handles <think> blocks and ``` fences). */
export function extractJSON(text: string): unknown {
  let t = text.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t);
  } catch {
    // Find the first balanced {...} block
    const start = t.indexOf('{');
    if (start < 0) throw new Error('No JSON object in model output');
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) return JSON.parse(t.slice(start, i + 1));
    }
    throw new Error('Unterminated JSON object in model output');
  }
}

async function callGemini({ system, user, temperature = 0.7 }: JSONRequest): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL()}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json', temperature },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
  if (!text) throw new Error('Gemini returned an empty response');
  return text;
}

async function callGroq({ system, user, temperature = 0.7 }: JSONRequest): Promise<string> {
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model: GROQ_MODEL(),
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return data?.choices?.[0]?.message?.content || '';
}

async function callOllama({ system, user, temperature = 0.5 }: JSONRequest): Promise<string> {
  const res = await fetch(`${OLLAMA_URL()}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: OLLAMA_MODEL(),
      stream: false,
      format: 'json',
      think: false,
      options: { temperature },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}`);
  const data = await res.json();
  return data?.message?.content || '';
}

const CALLERS: Record<LLMProviderName, (r: JSONRequest) => Promise<string>> = {
  gemini: callGemini,
  groq: callGroq,
  ollama: callOllama,
};

/**
 * Ask the provider chain for JSON and validate it with `parse`.
 * `parse` must throw (e.g. zod .parse) when the shape is wrong.
 */
export async function generateJSON<T>(req: JSONRequest, parse: (raw: unknown) => T): Promise<LLMResult<T>> {
  const providers = configuredProviders();
  if (providers.length === 0) throw new Error('NO_PROVIDER');

  const errors: string[] = [];
  for (const provider of providers) {
    let userMsg = req.user;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const text = await CALLERS[provider]({ ...req, user: userMsg });
        const data = parse(extractJSON(text));
        return { data, provider, model: modelFor(provider) };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${provider}#${attempt + 1}: ${msg}`);
        // Network/quota errors -> next provider; shape errors -> retry once with feedback
        if (/^(Gemini|Groq|Ollama) \d{3}|timeout|fetch failed|aborted/i.test(msg)) break;
        userMsg = `${req.user}\n\nYour previous answer was invalid: ${msg.slice(0, 500)}\nReturn ONLY corrected JSON.`;
      }
    }
  }
  throw new Error(`All AI providers failed. ${errors.join(' | ')}`);
}
