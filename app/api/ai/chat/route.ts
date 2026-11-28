import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/ai/rate-limit';
import { z } from 'zod';
import { generateJSON } from '@/lib/ai/llm';

/**
 * Conversational front door. Decides whether the user has described an app well enough
 * to build a splash ("build" + a clean brief) or whether to reply and ask ("ask").
 */
const RequestSchema = z.object({
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1500) })).min(1).max(20),
});

const ReplySchema = z.object({
  action: z.enum(['ask', 'build']),
  reply: z.string().min(1).max(400),
  brief: z.string().max(600).optional(),
  suggestions: z.array(z.string().max(80)).max(4).optional(),
});
type Reply = z.infer<typeof ReplySchema>;

const SYSTEM = `You are RippleOne, a friendly agent that designs animated mobile splash screens.
Read the conversation. Decide:
- "build" when the user has given at least WHAT the app is (a product/purpose) or an app name plus some hint of it.
  Then write "brief": one sentence combining everything said (name, what it does, vibe/colours). If no name was given, invent a short fitting one.
  "reply": a short line like "Great — building a splash for X now."
- "ask" when the message is a greeting, small talk, a single vague word, or unrelated to an app.
  "reply": warm, short (max 2 sentences), ask for the app's name and what it does. Answer simple questions about RippleOne briefly.
  "suggestions": 3 short example app descriptions the user could click (e.g. "Fitness tracker called Pulse, energetic orange").
Return ONLY JSON: {"action":"ask"|"build","reply":string,"brief"?:string,"suggestions"?:string[]}`;

const GREETING = /^(hi+|hello+|hey+|hii+|yo|sup|hola|namaste|vanakkam|test|ok|okay|thanks?|thank you|good (morning|evening|afternoon))\b[!. ]*$/i;
const EXAMPLES = [
  'Fitness tracker called Pulse, energetic orange',
  'Food delivery app Bitely, warm and playful',
  'Finance app Ledgerly, premium dark navy',
];

/** Offline fallback: ask on greetings / very short input, otherwise build from everything the user said. */
function heuristic(userTexts: string[]): Reply {
  const last = userTexts[userTexts.length - 1].trim();
  const words = last.split(/\s+/).filter(Boolean);
  if (userTexts.length === 1 && (GREETING.test(last) || words.length < 2)) {
    return {
      action: 'ask',
      reply: "Hi! I design animated splash screens for apps. What's your app called, and what does it do?",
      suggestions: EXAMPLES,
    };
  }
  return { action: 'build', reply: 'Got it — building your splash now.', brief: userTexts.join('. ') };
}

export async function POST(request: NextRequest) {
  const limited = rateLimit(request);
  if (limited) return limited;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 }); }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Invalid conversation' }, { status: 400 });

  const { messages } = parsed.data;
  const userTexts = messages.filter(m => m.role === 'user').map(m => m.text);
  if (!userTexts.length) return NextResponse.json({ error: 'No user message' }, { status: 400 });

  // Obvious greetings never need a model round-trip.
  const last = userTexts[userTexts.length - 1].trim();
  if (userTexts.length === 1 && GREETING.test(last)) return NextResponse.json(heuristic(userTexts));

  try {
    const transcript = messages.map(m => `${m.role === 'user' ? 'User' : 'RippleOne'}: ${m.text}`).join('\n');
    const { data } = await generateJSON({ system: SYSTEM, user: transcript, temperature: 0.4 }, raw => ReplySchema.parse(raw));
    if (data.action === 'build' && !data.brief) data.brief = userTexts.join('. ');
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(heuristic(userTexts));
  }
}
