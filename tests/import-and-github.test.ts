import { describe, expect, it } from 'vitest';
import { parseFigmaUrl, isFigmaImageHost } from '@/lib/import/figma';
import { cssColorToHex } from '@/lib/import/plan';
import { normaliseRepo } from '@/lib/github/repo';

describe('parseFigmaUrl', () => {
  it('reads the file key and node id from design and file links', () => {
    expect(parseFigmaUrl('https://www.figma.com/design/AbCdEfGhIjKl123/My-App?node-id=12-34')).toEqual({ key: 'AbCdEfGhIjKl123', nodeId: '12:34' });
    expect(parseFigmaUrl('https://figma.com/file/AbCdEfGhIjKl123/Thing')).toEqual({ key: 'AbCdEfGhIjKl123', nodeId: undefined });
  });

  it('rejects links that are not Figma files', () => {
    expect(parseFigmaUrl('https://example.com/design/AbCdEfGhIjKl123')).toBeNull();
    expect(parseFigmaUrl('not a url')).toBeNull();
  });
});

describe('isFigmaImageHost', () => {
  it('allows Figma image hosts over https', () => {
    expect(isFigmaImageHost('https://figma-alpha-api.s3.us-west-2.amazonaws.com/images/abc')).toBe(true);
    expect(isFigmaImageHost('https://s3-alpha.figma.com/img/abc')).toBe(true);
    expect(isFigmaImageHost('http://s3-alpha.figma.com/img/abc')).toBe(false);
  });

  it('blocks look-alike and other hosts (the image proxy relies on this)', () => {
    expect(isFigmaImageHost('https://figma.com.evil.example/x.png')).toBe(false);
    expect(isFigmaImageHost('https://notfigma.com/x.png')).toBe(false);
    expect(isFigmaImageHost('https://evil.example.com/x.png')).toBe(false);
    expect(isFigmaImageHost('http://localhost:3000/x.png')).toBe(false);
  });
});

describe('cssColorToHex', () => {
  it('normalises hex and rgb colours', () => {
    expect(cssColorToHex('#abc')).toBe('#AABBCC');
    expect(cssColorToHex('#ff6916')).toBe('#FF6916');
    expect(cssColorToHex('rgb(255, 105, 22)')).toBe('#FF6916');
    expect(cssColorToHex('rgba(0 0 0 / 0.5)')).toBe('#000000');
  });

  it('returns null for transparent or unknown colours', () => {
    expect(cssColorToHex('rgba(10, 20, 30, 0)')).toBeNull();
    expect(cssColorToHex('papayawhip')).toBeNull();
    expect(cssColorToHex(null)).toBeNull();
  });
});

describe('normaliseRepo', () => {
  it('accepts owner/name, https and git URLs', () => {
    expect(normaliseRepo('octo/app')).toBe('octo/app');
    expect(normaliseRepo('https://github.com/octo/app')).toBe('octo/app');
    expect(normaliseRepo('https://github.com/octo/app.git')).toBe('octo/app');
    expect(normaliseRepo('git@github.com:octo/app.git')).toBe('octo/app');
  });

  it('rejects input without an owner and name', () => {
    expect(normaliseRepo('just-a-word')).toBeNull();
    expect(normaliseRepo('')).toBeNull();
  });
});
