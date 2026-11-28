import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/ai/rate-limit';
import { z } from 'zod';
import { generateJSON } from '@/lib/ai/llm';
import { SplashSpecSchema, type SplashSpec } from '@/lib/ai/splash-spec';
import { buildProjectFromSpec } from '@/lib/ai/spec-builder';
import { PICK_SYSTEM, REFINE_SYSTEM } from '@/lib/ai/prompts';
import { TemplatePickSchema, heuristicSpec, specFromPick } from '@/lib/ai/heuristic-spec';

const RequestSchema = z.object({
  prompt: z.string().trim().min(2).max(1500),
  /** Pass the previous spec to refine it instead of starting over. */
  spec: z.unknown().optional(),
});

export async function POST(request: NextRequest) {
  const limited = rateLimit(request);
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const parsed = RequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Describe your app in a few words (2–1500 characters).' }, { status: 400 });
  }
  const { prompt } = parsed.data;
  const previous = parsed.data.spec ? SplashSpecSchema.safeParse(parsed.data.spec) : null;

  let spec: SplashSpec;
  let engine = 'built-in';
  let model = 'heuristic';
  let warning: string | undefined;

  try {
    const result = previous?.success
      ? await generateJSON(
          {
            system: REFINE_SYSTEM,
            user: `Current spec: ${JSON.stringify(previous.data)}\n\nChange request: ${prompt}\n\nUpdated spec:`,
            temperature: 0.4,
          },
          raw => SplashSpecSchema.parse(raw),
        )
      : await generateJSON(
          // Fast path: pick a curated template + personalise (~80 output tokens).
          { system: PICK_SYSTEM, user: `App description: ${prompt}\n\nJSON:`, temperature: 0.4 },
          raw => specFromPick(TemplatePickSchema.parse(raw)),
        );
    spec = result.data;
    engine = result.provider;
    model = result.model;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg !== 'NO_PROVIDER') console.warn('[ai/generate] provider chain failed:', msg);
    warning = msg === 'NO_PROVIDER'
      ? 'No AI key configured — used the built-in designer. Add GEMINI_API_KEY to .env.local for real AI.'
      : 'AI providers were unavailable (quota or network) — used the built-in designer.';
    spec = heuristicSpec(prompt, previous?.success ? previous.data : undefined);
  }

  const project = buildProjectFromSpec(spec, prompt);
  return NextResponse.json({ project, spec, engine, model, warning, explanation: spec.rationale });
}
