import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  SPA_FALLBACK_FILE,
  fillPlaceholders,
  pagePath,
  prerenderedPages,
  publicOrigin,
  robotsTxt,
  sitemapXml,
  spaShellFile,
  textDocuments,
} from '../src/http/staticWeb';

function build(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'foundation-web-'));
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), body);
  }
  return dir;
}

test('una página es su dirección, con o sin la barra final; la raíz es la raíz', () => {
  assert.equal(pagePath('/'), '/');
  assert.equal(pagePath(''), '/');
  assert.equal(pagePath('/docs'), '/docs');
  assert.equal(pagePath('/docs/'), '/docs');
  assert.equal(pagePath('/docs/un-servidor-mcp//'), '/docs/un-servidor-mcp');
});

test('las páginas son las que el build escribió como index.html, y nada más', () => {
  const dir = build({
    'index.html': 'portada',
    'docs/index.html': 'guía',
    'docs/un-servidor-mcp/index.html': 'una página',
    'docs/un-servidor-mcp.md': 'la página en markdown',
    'assets/app-abc.js': 'js',
    '.oculto/index.html': 'no es una página',
    [SPA_FALLBACK_FILE]: 'cascarón',
  });
  try {
    const pages = prerenderedPages(dir);
    assert.deepEqual([...pages.keys()].sort(), ['/', '/docs', '/docs/un-servidor-mcp']);
    assert.equal(pages.get('/docs'), join(dir, 'docs', 'index.html'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('los documentos de texto son los .md y .txt que el build dejó, por su dirección; lo de assets no', () => {
  const dir = build({
    'llms.txt': 'índice',
    'docs/un-servidor-mcp.md': 'una página',
    'en/docs.md': 'the guide',
    'assets/licencias.txt': 'código, no documento',
    'index.html': 'portada',
  });
  try {
    const documents = textDocuments(dir);
    assert.deepEqual([...documents.keys()].sort(), ['/docs/un-servidor-mcp.md', '/en/docs.md', '/llms.txt']);
    assert.equal(documents.get('/llms.txt'), join(dir, 'llms.txt'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('el origen llena lo que el build dejó marcado; sin nada que llenar, van los mismos bytes', () => {
  const body = Buffer.from('Conectá {ISSUER}/mcp y leé {ISSUER}/docs.', 'utf8');
  assert.equal(fillPlaceholders(body, { '{ISSUER}': 'https://torfax.example' }).toString('utf8'), 'Conectá https://torfax.example/mcp y leé https://torfax.example/docs.');
  assert.equal(fillPlaceholders(body, undefined), body);
  assert.equal(fillPlaceholders(body, {}), body);
  assert.equal(fillPlaceholders(Buffer.from('sin marcas'), { '{ISSUER}': 'x' }).toString(), 'sin marcas');
});

test('el cascarón de la SPA: el que dejó el build al prerenderizar; si no prerenderizó, su index.html', () => {
  const prerendered = build({ 'index.html': 'portada', [SPA_FALLBACK_FILE]: 'cascarón' });
  const plain = build({ 'index.html': 'cascarón' });
  try {
    assert.equal(spaShellFile(prerendered), join(prerendered, SPA_FALLBACK_FILE));
    assert.equal(spaShellFile(plain), join(plain, 'index.html'));
  } finally {
    rmSync(prerendered, { recursive: true, force: true });
    rmSync(plain, { recursive: true, force: true });
  }
});

test('el origen público sale de una URL http(s), o no hay', () => {
  assert.equal(publicOrigin('https://torfax.example/'), 'https://torfax.example');
  assert.equal(publicOrigin(' http://localhost:4750 '), 'http://localhost:4750');
  assert.equal(publicOrigin(''), null);
  assert.equal(publicOrigin(undefined), null);
  assert.equal(publicOrigin('no es una url'), null);
  assert.equal(publicOrigin('ftp://torfax.example'), null);
});

test('robots.txt deja leer todo, deja afuera lo que es API y nombra el sitemap por su dirección absoluta', () => {
  const robots = robotsTxt('https://torfax.example', ['/v1', '/oauth']);
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Allow: \/$/m);
  assert.match(robots, /^Disallow: \/v1$/m);
  assert.match(robots, /^Disallow: \/oauth$/m);
  assert.match(robots, /^Sitemap: https:\/\/torfax\.example\/sitemap\.xml$/m);
});

test('el sitemap lista cada página, absoluta, la raíz primero y sin repetir', () => {
  const xml = sitemapXml('https://torfax.example', ['/docs', '/', '/docs/a&b', '/docs']);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, ['https://torfax.example/', 'https://torfax.example/docs', 'https://torfax.example/docs/a&amp;b']);
});
