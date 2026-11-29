/**
 * Guards for project strings that end up inside generated files (HTML <style>/<script>, TSX source).
 * Projects can come from imported files or direct API calls, so nothing in them is trusted.
 */

// Characters and tokens that could end a CSS declaration/block, open a comment, load something,
// or close the surrounding <style> tag. Normal colours, gradients, fonts and shadows never need them.
const UNSAFE_CSS = /[<>{};\\]|\/\*|\*\/|@import|expression\s*\(|javascript:|url\s*\(/i;

/** True for a plain CSS value: colours, gradients, font stacks, shadows, numbers with units. */
export function isSafeCssValue(v: string): boolean {
  return v.length <= 500 && !UNSAFE_CSS.test(v);
}

/** Use a CSS value only if it is safe; otherwise fall back (generators never emit unsafe CSS). */
export function cssValue(v: string | number | undefined | null, fallback = 'initial'): string {
  if (v === undefined || v === null) return fallback;
  const s = String(v);
  return isSafeCssValue(s) ? s : fallback;
}

/** Images may only come from inline data, HTTPS, blob URLs or same-site paths. */
export function isSafeAssetUrl(v: string): boolean {
  return /^(data:image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]|https:\/\/|blob:|\/(?!\/))/i.test(v) && v.length <= 8_000_000;
}

/** A quoted CSS url(): only safe schemes, with every character that could escape the string escaped. */
export function cssUrl(v: string): string {
  if (!isSafeAssetUrl(v)) return 'none';
  return `url("${v.replace(/[\\"'\n\r\f<>]/g, c => `\\${c.charCodeAt(0).toString(16)} `)}")`;
}

/** JSON for an inline <script>: cannot close the tag or break on JS line separators. */
export function scriptJSON(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** Text safe for a single-line // comment in generated source. */
export function commentText(s: string): string {
  return s.replace(/[\r\n\u2028\u2029]+/g, ' ').replace(/\*\//g, '* /').slice(0, 200);
}
