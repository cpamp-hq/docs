import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { channel } from '../.vitepress/channel.ts';
import { generateNextRedirects } from '../scripts/generate-next-redirects.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('v2 GA channel decouples major=2 sidebar gating from prerelease beta/noindex flags', () => {
  assert.equal(channel.branch, 'main');
  assert.equal(channel.base, '/');
  assert.equal(channel.major, 2);
  assert.equal(channel.beta, false);
  assert.equal(channel.legacy, false);

  const config = fs.readFileSync(path.join(ROOT, '.vitepress/config.ts'), 'utf8');
  assert(config.includes('const isV2 = channel.major === 2;'));
  assert(config.includes("const demoUrl = 'https://cpamp-demo.seakee.dev/';"));
  assert(config.includes('channel.beta || channel.legacy'));
  assert(config.includes("https://cpamp-docs.seakee.dev/v1/"));
  assert(!config.includes("cpamp-docs.seakee.dev/next/"));
  assert(!config.includes("cpamp-demo.seakee.dev/v2/"));
});

test('generateNextRedirects emits redirect stubs for v2 routes, skips v1/404, and mirrors raw Markdown', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cpamp-docs-redirects-'));
  try {
    const put = (rel, content = '<html></html>') => {
      const abs = path.join(tmp, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content, 'utf8');
    };
    put('index.html');
    put('404.html');
    put('en/index.html');
    put('deployment/docker.html');
    put('en/guide/getting-started.html');
    put('v1/index.html');
    put('v1/en/index.html');
    put('agent-deploy-v2.md', '# zh runbook\n');
    put('agent-deploy-v2.en.md', '# en runbook\n');

    const result = generateNextRedirects(tmp);
    assert.equal(result.htmlCount, 4);
    assert.deepEqual(result.copiedMarkdown, ['agent-deploy-v2.en.md', 'agent-deploy-v2.md']);

    const rootStub = fs.readFileSync(path.join(tmp, 'next/index.html'), 'utf8');
    assert(rootStub.includes('content="noindex"'));
    assert(rootStub.includes('content="0; url=/"'));
    assert(rootStub.includes('href="https://cpamp-docs.seakee.dev/"'));
    assert(rootStub.includes('window.location.replace("/" + window.location.search + window.location.hash);'));

    const enStub = fs.readFileSync(path.join(tmp, 'next/en/index.html'), 'utf8');
    assert(enStub.includes('content="0; url=/en/"'));
    assert(enStub.includes('href="https://cpamp-docs.seakee.dev/en/"'));

    const dockerStub = fs.readFileSync(path.join(tmp, 'next/deployment/docker.html'), 'utf8');
    assert(dockerStub.includes('content="0; url=/deployment/docker.html"'));
    assert(dockerStub.includes('href="https://cpamp-docs.seakee.dev/deployment/docker.html"'));

    assert(!fs.existsSync(path.join(tmp, 'next/404.html')));
    assert(!fs.existsSync(path.join(tmp, 'next/v1/index.html')));
    assert.equal(fs.readFileSync(path.join(tmp, 'next/agent-deploy-v2.md'), 'utf8'), '# zh runbook\n');
    assert.equal(fs.readFileSync(path.join(tmp, 'next/agent-deploy-v2.en.md'), 'utf8'), '# en runbook\n');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
