/**
 * Read a GitHub repository just enough to design and explain a splash for it:
 * the app's name, what it does, its framework, brand colours and icon, plus a few
 * facts the AI uses to explain where the splash goes. Only a handful of small files
 * are read, never the whole codebase, and nothing is stored.
 */

export interface RepoSummary {
  fullName: string;
  url: string;
  branch: string;
  framework: string;
  appName: string;
  description: string;
  colors: string[];
  logo: string | null;
  logoPath: string | null;
  /** Facts for the AI: entry files, splash packages, notable dependencies, top folders. */
  facts: string[];
}
export interface RepoListItem { fullName: string; private: boolean; language: string | null; description: string | null }

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const API = 'https://api.github.com';

async function gh(path: string, token: string, accept = 'application/vnd.github+json'): Promise<Response> {
  const res = await fetch(API + path, {
    headers: { Authorization: `Bearer ${token}`, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'RippleOne' },
    cache: 'no-store',
  });
  if (res.status === 401) throw new GitHubError(401, 'GitHub did not accept this token. Create a new one in GitHub → Settings → Developer settings → Personal access tokens.');
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') throw new GitHubError(429, 'GitHub is limiting requests right now. Try again in a few minutes.');
  if (res.status === 403) throw new GitHubError(403, 'This token cannot read that repository. Give it read access to the repo (Contents: Read-only).');
  if (res.status === 404) throw new GitHubError(404, "Couldn't find that repository. Check the name, and that the token can see it.");
  return res;
}
async function ghJson<T>(path: string, token: string): Promise<T> {
  const res = await gh(path, token);
  if (!res.ok) throw new GitHubError(502, `GitHub returned an error (${res.status}). Try again.`);
  return res.json() as Promise<T>;
}

export async function listRepos(token: string): Promise<RepoListItem[]> {
  const repos = await ghJson<{ full_name: string; private: boolean; language: string | null; description: string | null }[]>(
    '/user/repos?per_page=60&sort=pushed&affiliation=owner,collaborator,organization_member', token);
  return repos.map(r => ({ fullName: r.full_name, private: r.private, language: r.language, description: r.description }));
}

/** "https://github.com/a/b", "github.com/a/b.git", "a/b" → "a/b" */
export function normaliseRepo(input: string): string | null {
  const m = input.trim().replace(/\.git$/, '').match(/(?:github\.com[/:])?([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

const titleCase = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
const greyish = (hex: string) => {
  const n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
  return Math.max(r, g, b) - Math.min(r, g, b) < 24;
};

export async function summariseRepo(fullName: string, token: string): Promise<RepoSummary> {
  const repo = await ghJson<{ full_name: string; html_url: string; default_branch: string; description: string | null; name: string }>(`/repos/${fullName}`, token);
  const branch = repo.default_branch;
  const tree = await ghJson<{ tree: { path: string; type: string; size?: number }[] }>(`/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`, token);
  const files = tree.tree.filter(t => t.type === 'blob').map(t => t.path);
  const has = (p: string) => files.includes(p);
  const find = (re: RegExp, limit = 1) => files.filter(p => re.test(p) && !/(^|\/)(node_modules|build|\.dart_tool|Pods|dist|\.next)\//.test(p)).sort((a, b) => a.split('/').length - b.split('/').length).slice(0, limit);

  const read = async (path: string, max = 40_000): Promise<string> => {
    const res = await gh(`/repos/${fullName}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, token, 'application/vnd.github.raw+json');
    if (!res.ok) return '';
    return (await res.text()).slice(0, max);
  };

  const readme = find(/^readme\.(md|markdown|txt)$/i)[0];
  const [readmeText, pubspec, pkgText, appJson] = await Promise.all([
    readme ? read(readme, 6000) : '', has('pubspec.yaml') ? read('pubspec.yaml') : '', has('package.json') ? read('package.json') : '', has('app.json') ? read('app.json') : '',
  ]);
  let pkg: { name?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> } = {};
  try { pkg = JSON.parse(pkgText || '{}'); } catch { /* ignore */ }
  let expo: { name?: string; icon?: string; splash?: { backgroundColor?: string; image?: string }; primaryColor?: string } = {};
  try { const j = JSON.parse(appJson || '{}'); expo = j.expo ?? j; } catch { /* ignore */ }
  // Expo apps often configure themselves in app.config.ts/js instead of app.json.
  const appConfig = find(/^app\.config\.(ts|js|mjs|cjs)$/)[0];
  if (appConfig) {
    const t = await read(appConfig, 20_000);
    const pick = (re: RegExp) => t.match(re)?.[1];
    expo = {
      ...expo,
      name: expo.name || pick(/name:\s*['"`]([^'"`$]+)['"`]/),
      icon: expo.icon || pick(/icon:\s*['"`]\.?\/?([^'"`]+)['"`]/),
      splash: expo.splash ?? { backgroundColor: pick(/backgroundColor:\s*['"`](#[0-9a-fA-F]{6})['"`]/) },
    };
  }
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
  const flutterDeps = [...pubspec.matchAll(/^ {2}([a-z0-9_]+):/gm)].map(m => m[1]);

  // Framework
  const androidManifest = find(/(^|\/)src\/main\/AndroidManifest\.xml$/)[0];
  const framework = pubspec ? 'Flutter'
    : deps.includes('expo') ? 'Expo (React Native)'
    : deps.includes('react-native') ? 'React Native'
    : androidManifest && find(/\.xcodeproj\//).length ? 'Native Android + iOS'
    : androidManifest ? 'Native Android'
    : find(/\.xcodeproj\//).length ? 'Native iOS'
    : deps.includes('next') ? 'Next.js (web)'
    : deps.includes('react') ? 'React (web)'
    : 'Unknown';

  // Name
  const stringsXml = find(/(^|\/)src\/main\/res\/values\/strings\.xml$/)[0];
  const infoPlist = find(/(^|\/)Info\.plist$/)[0];
  const [strings, plist] = await Promise.all([stringsXml ? read(stringsXml) : '', infoPlist ? read(infoPlist) : '']);
  const androidName = strings.match(/<string name="app_name">([^<]+)<\/string>/)?.[1];
  const iosName = plist.match(/<key>CFBundleDisplayName<\/key>\s*<string>([^<$]+)<\/string>/)?.[1];
  const pubName = pubspec.match(/^name:\s*([\w-]+)/m)?.[1];
  const appName = (expo.name || androidName || iosName || (pubName && titleCase(pubName)) || (pkg.name && titleCase(pkg.name.replace(/^@[^/]+\//, ''))) || titleCase(repo.name)).trim().slice(0, 40);

  // Description
  const readmePara = readmeText.split(/\n\s*\n/).map(p => p.replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*_`|]/g, '').replace(/\s+/g, ' ').trim())
    .find(p => p.length > 30 && !/^(badge|build|license|getting started|table of contents)/i.test(p));
  const pubDesc = pubspec.match(/^description:\s*["']?(.+?)["']?\s*$/m)?.[1];
  const description = (repo.description || (pubDesc && !/^a new flutter project/i.test(pubDesc) ? pubDesc : '') || readmePara || '').slice(0, 220);

  // Colours: config first, then colour/theme files, most frequent non-grey first
  const colourFiles = [...find(/(^|\/)res\/values\/colors\.xml$/, 2), ...find(/(^|\/)(theme|themes|colors?|palette|app_colors?|constants\/Colors)\.(dart|ts|tsx|js|kt|swift)$/i, 4), ...find(/^tailwind\.config\.(js|ts|cjs|mjs)$/, 1)];
  const colourText = (await Promise.all(colourFiles.map(f => read(f, 20_000)))).join('\n') + '\n' + appJson;
  const counts = new Map<string, number>();
  for (const m of colourText.matchAll(/#([0-9a-fA-F]{6})\b|0x[fF]{2}([0-9a-fA-F]{6})\b/g)) {
    const hex = '#' + (m[1] || m[2]).toUpperCase();
    counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
  const first = [expo.splash?.backgroundColor, expo.primaryColor].filter((c): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c)).map(c => c.toUpperCase());
  const colors = [...new Set([...first, ...ranked.filter(h => !greyish(h)), ...ranked])].slice(0, 4);

  // Logo
  const logoPath = [
    expo.icon?.replace(/^\.\//, ''),
    ...['assets/icon.png', 'assets/images/icon.png', 'assets/images/logo.png', 'assets/logo.png', 'assets/icon/icon.png'].filter(has),
    find(/AppIcon\.appiconset\/[^/]*1024[^/]*\.png$/)[0],
    find(/mipmap-xxxhdpi\/ic_launcher(_foreground)?\.png$/)[0],
    find(/(^|\/)(assets|public|res|images?)\/.*logo[^/]*\.(png|svg|jpe?g|webp)$/i)[0],
    ...['public/logo.svg', 'public/logo.png', 'public/icon.png', 'public/favicon.png'].filter(has),
  ].find(p => p && has(p)) ?? null;
  let logo: string | null = null;
  if (logoPath) {
    const res = await gh(`/repos/${fullName}/contents/${logoPath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, token, 'application/vnd.github.raw+json');
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 700_000) {
        const ext = logoPath.split('.').pop()!.toLowerCase();
        const type = ext === 'svg' ? 'image/svg+xml' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : ext === 'webp' ? 'image/webp' : 'image/png';
        logo = `data:${type};base64,${buf.toString('base64')}`;
      }
    }
  }

  // Facts for project-specific explanations
  const entry = ['lib/main.dart', 'App.tsx', 'App.js', 'app/_layout.tsx', 'src/App.tsx', 'index.js'].filter(has);
  const splashPkgs = [...flutterDeps, ...deps].filter(d => /(^|[-_])splash/i.test(d));
  const notable = (pubspec ? flutterDeps : deps).filter(d => /router|navigation|lottie|riverpod|provider|bloc|redux|expo-router|get$/i.test(d)).slice(0, 8);
  const top = [...new Set(files.map(f => f.split('/')[0]).filter(f => !f.startsWith('.')))].slice(0, 14);
  const facts = [
    `Framework: ${framework}`,
    entry.length ? `Entry files: ${entry.join(', ')}` : '',
    splashPkgs.length ? `Splash packages already used: ${splashPkgs.join(', ')}` : 'No splash package installed yet',
    notable.length ? `Notable packages: ${notable.join(', ')}` : '',
    androidManifest ? `Android manifest: ${androidManifest}` : '',
    infoPlist ? `iOS Info.plist: ${infoPlist}` : '',
    logoPath ? `App icon: ${logoPath}` : 'No app icon found',
    `Top-level folders/files: ${top.join(', ')}`,
  ].filter(Boolean);

  return { fullName: repo.full_name, url: repo.html_url, branch, framework, appName, description, colors, logo, logoPath, facts };
}
