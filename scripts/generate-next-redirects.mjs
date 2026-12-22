import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE_ORIGIN = 'https://cpamp-docs.seakee.dev';
const SKIP_TOP_LEVEL_DIRS = new Set(['v1', 'next', 'assets', 'brand']);

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const toTargetPath = (relHtmlPath) => {
  const normalized = relHtmlPath.replaceAll(path.sep, '/');
  if (normalized === 'index.html') return '/';
  if (normalized.endsWith('/index.html')) return `/${normalized.slice(0, -'index.html'.length)}`;
  return `/${normalized}`;
};

const renderRedirectHtml = (targetPath) => {
  const canonicalUrl = `${SITE_ORIGIN}${targetPath}`;
  const escapedTarget = escapeHtml(targetPath);
  const escapedCanonical = escapeHtml(canonicalUrl);
  const jsonTarget = JSON.stringify(targetPath);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Redirecting to ${escapedTarget}</title>
    <link rel="canonical" href="${escapedCanonical}" />
    <meta http-equiv="refresh" content="0; url=${escapedTarget}" />
    <script>
      window.location.replace(${jsonTarget} + window.location.search + window.location.hash);
    </script>
  </head>
  <body>
    <p>This page has moved to <a href="${escapedTarget}">${escapedTarget}</a>.</p>
  </body>
</html>
`;
};

const collectRoutes = (siteDir) => {
  const htmlRoutes = [];
  const visit = (dir, relBase) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (relBase === '' && entry.isDirectory() && SKIP_TOP_LEVEL_DIRS.has(entry.name)) continue;
      if (relBase === '' && entry.isFile() && entry.name === '404.html') continue;
      const abs = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) visit(abs, rel);
      else if (entry.isFile() && entry.name.endsWith('.html')) htmlRoutes.push(rel);
    }
  };
  visit(siteDir, '');
  return htmlRoutes.sort();
};

export const generateNextRedirects = (siteDir) => {
  const resolvedSite = path.resolve(siteDir);
  if (!fs.existsSync(resolvedSite)) {
    throw new Error(`Site directory does not exist: ${resolvedSite}`);
  }
  const nextDir = path.join(resolvedSite, 'next');
  fs.rmSync(nextDir, { recursive: true, force: true });
  fs.mkdirSync(nextDir, { recursive: true });

  const htmlRoutes = collectRoutes(resolvedSite);
  for (const rel of htmlRoutes) {
    const targetPath = toTargetPath(rel);
    const outFile = path.join(nextDir, rel);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, renderRedirectHtml(targetPath), 'utf8');
  }

  // Mirror root raw Markdown runbooks (e.g. agent-deploy-v2*.md) so non-JS fetchers still get 200 OK.
  const copiedMarkdown = [];
  for (const entry of fs.readdirSync(resolvedSite, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    fs.copyFileSync(path.join(resolvedSite, entry.name), path.join(nextDir, entry.name));
    copiedMarkdown.push(entry.name);
  }
  copiedMarkdown.sort();

  return { htmlCount: htmlRoutes.length, copiedMarkdown };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const siteArg = process.argv[2];
  if (!siteArg) {
    console.error('Usage: node scripts/generate-next-redirects.mjs <site-dir>');
    process.exit(1);
  }
  const result = generateNextRedirects(siteArg);
  console.log(
    `Generated ${result.htmlCount} /next/ HTML redirect stub(s) and copied ${result.copiedMarkdown.length} root Markdown file(s).`
  );
}
