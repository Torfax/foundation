import { existsSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';

/**
 * A web interface built to static files, some of whose pages are written as HTML at build time
 * (prerendered) so that whoever reads without running JavaScript — a search engine, an agent, a
 * `curl` — gets their text. The rest of the addresses are the single-page app's: one shell that the
 * browser's router fills in.
 *
 * What lives here is framework-agnostic: which pages the build wrote, which file is the shell, and
 * the two documents a public origin answers for crawlers (`robots.txt`, RFC 9309, and the sitemap,
 * sitemaps.org 0.9). `@torfax/foundation/nest` wires it into the origin (`configureStaticWeb`).
 */

/**
 * The shell for every address the build did not prerender, as a prerendering build names it next to its
 * pages. A build that prerenders nothing has no such file: its `index.html` is the shell.
 */
export const SPA_FALLBACK_FILE = '__spa-fallback.html';

/** The page an address names: `/docs/` and `/docs` are one page, and the root stays `/`. */
export function pagePath(path: string): string {
  const trimmed = path.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

/**
 * The pages the build wrote: `index.html` is `/`, and `<dir>/index.html` is `/<dir>`. Read once, when the
 * origin starts, so an address is a page only if the build wrote it: nothing a request says reaches the
 * disk. Folders whose name starts with a dot are not pages.
 */
export function prerenderedPages(webDist: string): Map<string, string> {
  const pages = new Map<string, string>();
  const walk = (dir: string, path: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.')) walk(join(dir, entry.name), `${path}/${encodeURIComponent(entry.name)}`);
      } else if (entry.isFile() && entry.name === 'index.html') {
        pages.set(path === '' ? '/' : path, join(dir, entry.name));
      }
    }
  };
  walk(webDist, '');
  return pages;
}

/** The text documents a build ships for readers without a browser, by extension, with their media type. */
export const TEXT_DOCUMENT_TYPES: Readonly<Record<string, string>> = {
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * The text documents the build wrote next to its pages —a page in Markdown, `llms.txt`—, by their address. Like the
 * pages, read once when the origin starts. What is under `assets/` is code, not a document.
 */
export function textDocuments(webDist: string): Map<string, string> {
  const documents = new Map<string, string>();
  const walk = (dir: string, path: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && !(path === '' && entry.name === 'assets')) walk(join(dir, entry.name), `${path}/${encodeURIComponent(entry.name)}`);
      } else if (entry.isFile() && TEXT_DOCUMENT_TYPES[extname(entry.name).toLowerCase()]) {
        documents.set(`${path}/${encodeURIComponent(entry.name)}`, join(dir, entry.name));
      }
    }
  };
  walk(webDist, '');
  return documents;
}

/**
 * What a build leaves for the origin to fill when it serves a page or a text document: a token (its own address,
 * typically, which the build does not know) and what goes in its place. With nothing to fill, the bytes go as they are.
 */
export function fillPlaceholders(body: Buffer, placeholders: Readonly<Record<string, string>> | undefined): Buffer {
  const tokens = Object.entries(placeholders ?? {}).filter(([token]) => token.length > 0);
  if (tokens.length === 0) return body;
  let text = body.toString('utf8');
  const before = text;
  for (const [token, value] of tokens) text = text.split(token).join(value);
  return text === before ? body : Buffer.from(text, 'utf8');
}

/** The single-page app's shell: the build's fallback when it prerendered pages, its `index.html` when not. */
export function spaShellFile(webDist: string): string {
  const fallback = join(webDist, SPA_FALLBACK_FILE);
  return existsSync(fallback) ? fallback : join(webDist, 'index.html');
}

/** The origin a public web is at, from its configured address; nothing if that is not an http(s) URL. */
export function publicOrigin(publicUrl: string | undefined): string | null {
  if (!publicUrl?.trim()) return null;
  try {
    const url = new URL(publicUrl.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * `robots.txt` (RFC 9309): every crawler, also those of AI, may read the origin; what is API on it is kept out,
 * except what a standard publishes there for anyone to read (a discovery document, a description). The sitemap
 * is named by its absolute address, as the protocol asks.
 */
export function robotsTxt(origin: string, disallow: readonly string[]): string {
  return [
    '# Every crawler, also those of AI, may read the public pages of this origin (RFC 9309).',
    'User-agent: *',
    'Allow: /',
    ...disallow.map((prefix) => `Disallow: ${prefix}`),
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

const XML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

/** The sitemap (sitemaps.org 0.9): one `<loc>` per page the build wrote, absolute, root first. */
export function sitemapXml(origin: string, paths: Iterable<string>): string {
  const urls = [...new Set(paths)]
    .sort()
    .map((path) => `  <url><loc>${`${origin}${path}`.replace(/[&<>"']/g, (c) => XML_ESCAPES[c] ?? c)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}
