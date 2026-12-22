import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { channel } from '../.vitepress/channel.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const collectFiles = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', 'cache'].includes(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(abs, out);
    else if (/\.(md|ts|vue|yml)$/.test(entry.name)) out.push(abs);
  }
  return out;
};

test('1.x archive channel publishes under /v1/ with legacy noindex settings', () => {
  assert.equal(channel.branch, 'v1');
  assert.equal(channel.base, '/v1/');
  assert.equal(channel.beta, false);
  assert.equal(channel.legacy, true);

  const config = fs.readFileSync(path.join(ROOT, '.vitepress/config.ts'), 'utf8');
  assert(config.includes("content: 'noindex, follow'"));
  assert(config.includes('sitemap: channel.legacy ? undefined'));
  assert(config.includes("const demoUrl = 'https://cpamp-demo.seakee.dev/v1/'"));
  assert(config.includes("text: english ? '1.x (Legacy)' : '1.x（历史版本）'"));
  assert(config.includes("text: english ? 'v2' : 'v2 稳定版'"));

  const layout = fs.readFileSync(path.join(ROOT, '.vitepress/theme/Layout.vue'), 'utf8');
  assert(layout.includes('channel.legacy'));
  assert(layout.includes('maint/1.14'));
  assert(layout.includes('2027-01-01 UTC'));
  assert(layout.includes('https://cpamp-docs.seakee.dev/en/operations/update.html'));
  assert(layout.includes('https://cpamp-docs.seakee.dev/operations/update.html'));

  const prWorkflow = fs.readFileSync(path.join(ROOT, '.github/workflows/pr.yml'), 'utf8');
  assert(prWorkflow.includes('branches: [main, v1, next]'));
});

test('1.x archive docs avoid stale /next/ links and root v2 demo links', () => {
  const offenders = [];
  for (const abs of collectFiles(ROOT)) {
    const rel = path.relative(ROOT, abs).replaceAll(path.sep, '/');
    if (rel === '.github/workflows/deploy.yml' || rel === 'tests/archiveContracts.test.mjs') continue;
    const text = fs.readFileSync(abs, 'utf8');
    if (text.includes('cpamp-docs.seakee.dev/next/')) offenders.push(`${rel}: /next/ docs link`);
    if (/https:\/\/cpamp-demo\.seakee\.dev\/(?!v1\/)/.test(text)) {
      offenders.push(`${rel}: non-/v1/ demo link`);
    }
  }
  assert.deepEqual(offenders, []);
});
