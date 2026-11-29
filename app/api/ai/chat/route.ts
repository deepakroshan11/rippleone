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
  /** The user's connected GitHub repo, summarised in the browser (no token, no code). */
  repo: z.object({
    name: z.string().max(200), appName: z.string().max(80), framework: z.string().max(60), description: z.string().max(300),
    colors: z.array(z.string().max(9)).max(6), facts: z.array(z.string().max(300)).max(12),
  }).optional(),
});

const ReplySchema = z.object({
  action: z.enum(['ask', 'build']),
  reply: z.string().min(1).max(1400),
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

/** Extra instructions when a repo is connected. */
function repoPrompt(r: NonNullable<z.infer<typeof RequestSchema>['repo']>) {
  return `

The user connected their app's GitHub repo. Use it:
- Repo: ${r.name}. App: ${r.appName}. ${r.description ? `About: ${r.description}.` : ''} Brand colours: ${r.colors.join(', ') || 'unknown'}.
- ${r.facts.join('\n- ')}
- "build": when they ask for a splash (even just "make my splash"), write the brief from the repo: app name, what it does, its brand colours, plus anything they asked for.
- "ask": when they ask how to add the splash, where files go, or about their project, answer with steps specific to THIS repo
  (its framework, its entry files and packages), in plain short steps (max 6), mentioning real file paths. Say they can use
  Export → the ${r.framework.startsWith('Flutter') ? 'Flutter widget + Android & iOS launch screens' : r.framework.includes('React Native') || r.framework.includes('Expo') ? 'Lottie + Android & iOS launch screens' : 'Android & iOS launch screens + Lottie'} option in the editor.`;
}

/** Offline answer to "how do I add it" for a connected repo. */
function integrationSteps(r: NonNullable<z.infer<typeof RequestSchema>['repo']>): string {
  if (r.framework.startsWith('Flutter')) return `For ${r.appName} (Flutter): 1) In the editor choose Export → Flutter widget and Android & iOS launch screens. 2) Copy the Lottie file to assets/ and list it in pubspec.yaml. 3) Add the lottie package (flutter pub add lottie). 4) Show the splash widget first in lib/main.dart, then go to your home screen. 5) Copy the android/ and ios/ launch files into the same folders in your repo.`;
  if (r.framework.includes('Expo')) return `For ${r.appName} (Expo): 1) Export → Lottie and Android & iOS launch screens. 2) Set the splash image and backgroundColor in app.json. 3) npx expo install lottie-react-native, and show the Lottie intro in your first screen. 4) Rebuild with eas build.`;
  if (r.framework.includes('React Native')) return `For ${r.appName} (React Native): 1) Export → Lottie and Android & iOS launch screens. 2) Copy the android/ and ios/ files into your project. 3) npm i lottie-react-native and play the intro in App.tsx before your navigator. 4) Rebuild the app.`;
  return `For ${r.appName}: export Android & iOS launch screens (they include a README with exact folders) and the Lottie file for the animated intro, then copy them into your project.`;
}
const HOWTO = /\b(how|where|add|install|integrate|put|use|setup|set up)\b.*\b(splash|it|this|app|project)\b/i;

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

  const { messages, repo } = parsed.data;
  const userTexts = messages.filter(m => m.role === 'user').map(m => m.text);
  if (!userTexts.length) return NextResponse.json({ error: 'No user message' }, { status: 400 });

  // Obvious greetings never need a model round-trip.
  const last = userTexts[userTexts.length - 1].trim();
  if (userTexts.length === 1 && GREETING.test(last) && !repo) return NextResponse.json(heuristic(userTexts));

  try {
    const transcript = messages.map(m => `${m.role === 'user' ? 'User' : 'RippleOne'}: ${m.text}`).join('\n');
    const { data } = await generateJSON({ system: SYSTEM + (repo ? repoPrompt(repo) : ''), user: transcript, temperature: 0.4 }, raw => ReplySchema.parse(raw));
    if (data.action === 'build' && !data.brief) data.brief = userTexts.join('. ');
    return NextResponse.json(data);
  } catch {
    if (repo && HOWTO.test(last)) return NextResponse.json({ action: 'ask', reply: integrationSteps(repo) });
    if (repo) return NextResponse.json({ action: 'build', reply: `Building a splash for ${repo.appName} from your repo.`, brief: `Splash screen for ${repo.appName}. ${repo.description}. brand colours ${repo.colors.join(', ')}. ${last}`.slice(0, 600) });
    return NextResponse.json(heuristic(userTexts));
  }
}
