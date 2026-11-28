import { NextRequest, NextResponse } from 'next/server';
import { rateLimit } from '@/lib/ai/rate-limit';
import { z } from 'zod';
import { generateJSON } from '@/lib/ai/llm';
import { generateLocalAIOperations } from '@/lib/ai/local-ai-engine';
import { MODIFY_SYSTEM, summarizeProject } from '@/lib/ai/prompts';
import { ProjectSchema, ProjectOperationSchema } from '@/lib/validation/project-schema';
import type { Project, ProjectOperation } from '@/types/project';

const RequestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  project: ProjectSchema,
});

/** Model output: keep valid ops, drop invalid ones instead of failing the whole response. */
const ModelResponseSchema = z.object({
  operations: z.array(z.unknown()),
  explanation: z.string().optional(),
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
    return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 });
  }

  const { prompt } = parsed.data;
  const project = parsed.data.project as unknown as Project;

  const maxSize = parseInt(process.env.NEXT_PUBLIC_MAX_PROJECT_SIZE || '5242880', 10);
  if (JSON.stringify(project).length > maxSize) {
    return NextResponse.json({ error: `Project exceeds maximum size of ${maxSize} bytes` }, { status: 413 });
  }

  const layerIds = new Set(project.layers.map(l => l.id));
  const validate = (ops: unknown[]): ProjectOperation[] =>
    ops.flatMap(op => {
      const r = ProjectOperationSchema.safeParse(op);
      if (!r.success) return [];
      const o = r.data as ProjectOperation;
      // Reject operations that target layers that do not exist
      if ('layerId' in o && o.layerId && o.type !== 'change_color' && !layerIds.has(o.layerId)) return [];
      if (o.type === 'change_color' && o.target === 'layer' && (!o.layerId || !layerIds.has(o.layerId))) return [];
      return [o];
    });

  let operations: ProjectOperation[] = [];
  let explanation = '';
  let engine = 'built-in';

  try {
    const result = await generateJSON(
      {
        system: MODIFY_SYSTEM,
        user: `Current project: ${summarizeProject(project as any)}\n\nRequest: ${prompt}`,
        temperature: 0.3,
      },
      raw => {
        const r = ModelResponseSchema.parse(raw);
        const ops = validate(r.operations);
        if (ops.length === 0) throw new Error('No valid operations — use the exact operation shapes and existing layer ids.');
        return { ops, explanation: r.explanation };
      },
    );
    operations = result.data.ops;
    explanation = result.data.explanation || `Applied ${operations.length} change(s).`;
    engine = result.provider;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg !== 'NO_PROVIDER') console.warn('[ai/modify] provider chain failed, using built-in engine:', msg);
    const local = generateLocalAIOperations(prompt, project);
    operations = validate(local.operations);
    explanation = local.explanation;
  }

  return NextResponse.json({ operations, explanation, engine });
}
