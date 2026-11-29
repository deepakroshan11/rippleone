import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/export/route';
import { templateProject } from '@/lib/templates/template-project';
import { SPLASH_LIBRARY } from '@/lib/templates/splash-library';

const call = (body: unknown) => POST(new NextRequest('http://localhost/api/export', {
  method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}));
const project = templateProject(SPLASH_LIBRARY[0]);

describe('POST /api/export', () => {
  it('exports project JSON', async () => {
    const res = await call({ project, target: 'json' });
    expect(res.status).toBe(200);
    expect(JSON.parse(await res.text()).id).toBe(project.id);
  });

  it('exports a standalone HTML page', async () => {
    const res = await call({ project, target: 'html' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toMatch(/<html/i);
  });

  it('exports a React component', async () => {
    const res = await call({ project, target: 'react' });
    expect(res.status).toBe(200);
    expect(await res.text()).toMatch(/export default|export function/);
  });

  it('rejects formats that are rendered in the browser instead', async () => {
    for (const target of ['webm', 'mp4', 'gif']) expect((await call({ project, target })).status).toBe(400);
  });

  it('rejects bad JSON and invalid projects', async () => {
    expect((await call('{not json')).status).toBe(400);
    expect((await call({ project: { name: 'x' }, target: 'json' })).status).toBe(400);
  });
});
