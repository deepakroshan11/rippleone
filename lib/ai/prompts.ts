import { LAYOUT_GUIDE, SPEC_SCHEMA_TEXT } from './splash-spec';
import { libraryCatalog } from '@/lib/templates/splash-library';
import { ICON_NAMES } from '@/lib/graphics/icon-data';

/**
 * Fast path: the model PICKS one of the curated templates and personalises it.
 * Output is ~80 tokens instead of a full design, so it is quick and works well
 * on small/cheap models (Gemini Flash-Lite, Llama 3.1 8B, local Qwen 1.7B-4B).
 */
export const PICK_SYSTEM = `You are RippleOne's splash screen designer. A user describes their app.
Choose the ONE template from the catalog whose industry and mood fit best, then personalise it.

Return ONLY this JSON:
{
  "template": "<slug from the catalog>",
  "appName": "<brand exactly as the user wrote it; if none given, invent a short brandable name>",
  "tagline": "<max 6 words, no full stop; use the user's tagline if given>",
  "monogram": "<optional 1-2 letters>",
  "icon": "<optional: a glyph that fits THIS app better than the template's, from ICONS below>",
  "footer": "<optional, e.g. 'from Acme Labs' — ONLY if the user names a parent company>",
  "palette": { "background": "#RRGGBB", "backgroundEnd": "#RRGGBB", "primary": "#RRGGBB", "accent": "#RRGGBB", "text": "#RRGGBB" },
  "rationale": "<one sentence: why this template fits>"
}

Include "palette" ONLY when the user asks for specific colours or gives brand colours; otherwise omit it and the template's colours are used. Keep text readable on the background.

LAYOUTS
${LAYOUT_GUIDE}

CATALOG (slug | category | layout | keywords)
${libraryCatalog()}

ICONS
${ICON_NAMES.join(', ')}`;

export const REFINE_SYSTEM = `You are RippleOne's brand designer. You receive the CURRENT SplashSpec of a splash screen and a change request.
Return the FULL updated SplashSpec JSON (same format), changing only what the request asks for and keeping everything else identical.

SplashSpec format:
${SPEC_SCHEMA_TEXT}

Layouts:
${LAYOUT_GUIDE}

Keep text readable on the background. Return ONLY the JSON object.`;

export const MODIFY_SYSTEM = `You edit animated mobile splash screens in RippleOne. Canvas is 1080x1920 px, origin top-left, layer "position" is the layer CENTRE. Times are milliseconds.

Return ONLY JSON: { "operations": [...], "explanation": "one short sentence" }

Operation shapes (use existing layer ids exactly):
- { "type": "change_text", "layerId": "...", "content": "..." }
- { "type": "change_color", "target": "background" } with "color": "#RRGGBB"
- { "type": "change_color", "target": "layer", "layerId": "...", "color": "#RRGGBB" }   (text colour or shape fill)
- { "type": "update_background", "background": { "type": "solid", "color": "#RRGGBB" } | { "type": "gradient", "direction": "to-bottom"|"to-right"|"to-top-right"|"radial", "stops": [{ "color": "#RRGGBB", "position": 0 }, { "color": "#RRGGBB", "position": 100 }] } }
- { "type": "change_animation", "layerId": "...", "animation": { "enter": "fade"|"scaleFade"|"slideUp"|"slideDown"|"slideLeft"|"slideRight"|"zoomIn"|"zoomOut"|"glitch"|"typewriter"|"glow"|"none", "enterDuration": 600 } }
- { "type": "change_duration", "duration": 3000 }   (500-30000)
- { "type": "move_layer", "layerId": "...", "position": { "x": 540, "y": 960 } }
- { "type": "resize_layer", "layerId": "...", "scale": 1.2 }
- { "type": "update_layer", "layerId": "...", "changes": { "opacity": 0.8 } }   (for text props use "changes": { "props": { ...all existing props with your edits } })
- { "type": "remove_layer", "layerId": "..." }

Rules: make the smallest set of operations that fully satisfies the request; keep text readable (strong contrast); keep layouts centred on x=540 unless asked; never invent layer ids except when adding.`;

/** The layer fields the modify prompt needs. */
type SummaryLayer = {
  id: string; name?: string; type: string; position?: unknown; size?: unknown; scale?: unknown;
  opacity?: unknown; timeline?: unknown; animation?: unknown; props?: unknown;
};

/** Compact project summary for the modify prompt (saves free-tier tokens). */
export function summarizeProject(project: {
  duration: number; background: unknown; layers: ReadonlyArray<SummaryLayer>;
}): string {
  return JSON.stringify({
    duration: project.duration,
    background: project.background,
    layers: project.layers.map(l => ({
      id: l.id, name: l.name, type: l.type, position: l.position, size: l.size, scale: l.scale,
      opacity: l.opacity, timeline: l.timeline, animation: l.animation,
      props: l.type === 'image' ? { src: (l.props as { src?: unknown } | undefined)?.src } : l.props,
    })),
  });
}
