import { NextResponse } from 'next/server';
import { configuredProviders, modelFor } from '@/lib/ai/llm';

/** Reports which AI engine is active. Never exposes keys. */
export async function GET() {
  const providers = configuredProviders();
  const primary = providers[0];
  return NextResponse.json({
    available: true,
    engine: primary || 'built-in',
    model: primary ? modelFor(primary) : 'Built-in designer',
    fallbacks: providers.slice(1),
  });
}
