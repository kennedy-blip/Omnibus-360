import { NextResponse } from 'next/server';
import path from 'node:path';

export const revalidate = 300;
const MAX_INLINE_BYTES = 1_000_000;
const MAX_ASSETS = 8;

function decodeBase64(content: string) {
  return Buffer.from(content, 'base64').toString('utf8');
}


export async function GET(_request: Request, { params }: { params: Promise<{ owner: string; name: string }> }) {
  const { owner, name } = await params;
  if (!/^[\w.-]{1,100}$/.test(owner) || !/^[\w.-]{1,100}$/.test(name)) {
    return NextResponse.json({ error: 'Invalid repository path' }, { status: 400 });
  }

  const headers: HeadersInit = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const api = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const fail = (message: string, status = 200) => NextResponse.json({ supported: false, reason: message }, { status });

  try {
    const repoResponse = await fetch(api, { headers, next: { revalidate } });
    if (!repoResponse.ok) return fail(repoResponse.status === 404 ? 'Repository not found.' : 'Could not read this repository from GitHub.', repoResponse.status);
    const repo = await repoResponse.json();
    if (repo.private) return fail('Only public repositories can be previewed.', 404);
    const indexCandidates = ['index.html', 'public/index.html', 'dist/index.html', 'src/index.html', 'www/index.html'];
    let htmlPath = '';
    let html = '';

    for (const candidate of indexCandidates) {
      const response = await fetch(`${api}/contents/${candidate.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(repo.default_branch)}`, { headers, next: { revalidate } });
      if (!response.ok) continue;
      const file = await response.json();
      if (file.type === 'file' && file.content) {
        htmlPath = candidate;
        html = decodeBase64(file.content);
        break;
      }
    }
    if (!htmlPath) return fail('No root or public index.html was found. This built-in runner currently supports static HTML sites.');
    if (Buffer.byteLength(html, 'utf8') > MAX_INLINE_BYTES) return fail('The entry HTML is too large for the in-browser preview.');
    if (/<script\b[^>]*\btype\s*=\s*["']?module/i.test(html)) {
      return fail('This site uses JavaScript modules or a build step. The built-in static runner does not compile application frameworks; use the source/docs view or the optional external sandbox.');
    }

    const assetRefs: Array<{ kind: 'script' | 'style'; raw: string; filePath: string }> = [];
    const htmlDir = path.posix.dirname(htmlPath);
    const addRef = (kind: 'script' | 'style', raw: string) => {
      let decoded = raw.trim();
      try { decoded = decodeURIComponent(decoded); } catch { return; }
      if (!decoded || /^(?:[a-z]+:|\/\/|#|\/)/i.test(decoded)) return;
      const localPath = path.posix.normalize(path.posix.join(htmlDir === '.' ? '' : htmlDir, decoded.split(/[?#]/)[0]));
      if (localPath.startsWith('../') || localPath === '..' || localPath.startsWith('/')) return;
      if (kind === 'script' && !/\.js$/i.test(localPath)) return;
      if (kind === 'style' && !/\.css$/i.test(localPath)) return;
      if (!assetRefs.some((item) => item.kind === kind && item.filePath === localPath)) assetRefs.push({ kind, raw, filePath: localPath });
    };
    Array.from(html.matchAll(/<script\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1[^>]*>/gi)).forEach((match) => addRef('script', match[2]));
    Array.from(html.matchAll(/<link\b(?=[^>]*\brel\s*=\s*(["'])stylesheet\1)[^>]*\bhref\s*=\s*(["'])(.*?)\2[^>]*>/gi)).forEach((match) => addRef('style', match[3]));
    if (assetRefs.length > MAX_ASSETS) return fail(`Found more than ${MAX_ASSETS} local script/style assets; the built-in runner keeps previews intentionally small.`);

    const contents = new Map<string, string>();
    let totalBytes = Buffer.byteLength(html, 'utf8');
    for (const asset of assetRefs) {
      const url = `${api}/contents/${asset.filePath.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(repo.default_branch)}`;
      const response = await fetch(url, { headers, next: { revalidate } });
      if (!response.ok) continue;
      const file = await response.json();
      if (file.type !== 'file' || !file.content) continue;
      const text = decodeBase64(file.content);
      if (asset.kind === 'script' && /\b(?:import|export)\s+(?:[^;]*?\s+from\s+)?["']|\bimport\s*\(/m.test(text)) {
        return fail('A local script uses JavaScript modules. This preview mode intentionally does not compile dependencies or framework code.');
      }
      totalBytes += Buffer.byteLength(text, 'utf8');
      if (totalBytes > MAX_INLINE_BYTES) return fail('The combined HTML, CSS, and JavaScript is too large for the in-browser preview.');
      contents.set(`${asset.kind}:${asset.filePath}`, text);
    }

    let output = html;
    for (const asset of assetRefs) {
      const text = contents.get(`${asset.kind}:${asset.filePath}`);
      if (!text) continue;
      const safeText = asset.kind === 'script' ? text.replace(/<\/script/gi, '<\\/script') : text.replace(/<\/style/gi, '<\\/style');
      if (asset.kind === 'script') {
        output = output.replace(/<script\b([^>]*)\bsrc\s*=\s*(["'])(.*?)\2([^>]*)>\s*<\/script\s*>/gi, (whole, before, quote, src) => src === asset.raw ? `<script>${safeText}</script>` : whole);
      } else {
        output = output.replace(/<link\b([^>]*)\bhref\s*=\s*(["'])(.*?)\2([^>]*)>/gi, (whole, before, quote, href) => href === asset.raw && /\brel\s*=\s*(["'])stylesheet\1/i.test(whole) ? `<style>${safeText}</style>` : whole);
      }
    }

    if (/<script\b[^>]*\bsrc\s*=|<link\b(?=[^>]*\brel\s*=(["'])stylesheet\1)/i.test(output)) {
      return fail('This HTML depends on remote or unsupported JavaScript/CSS assets. The isolated preview only inlines small, local .js and .css files.');
    }

    const rawBase = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${encodeURIComponent(repo.default_branch)}/${htmlDir === '.' ? '' : `${htmlDir.split('/').map(encodeURIComponent).join('/')}/`}`;
    const security = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data: blob:; font-src https: data:; media-src https: data:; connect-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'; base-uri https://raw.githubusercontent.com">`;
    const base = `<base href="${rawBase}">`;
    if (/<head\b[^>]*>/i.test(output)) output = output.replace(/<head\b[^>]*>/i, (head) => `${head}${security}${base}`);
    else output = `<!doctype html><html><head>${security}${base}</head><body>${output}</body></html>`;

    return NextResponse.json({ supported: true, html: output, entry: htmlPath, branch: repo.default_branch, assets: contents.size }, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch {
    return fail('GitHub could not be reached. Please try again.', 502);
  }
}
