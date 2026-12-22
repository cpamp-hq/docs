import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { channel } from '../.vitepress/channel.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_ORIGIN = 'https://cpamp-docs.seakee.dev';
const CONTENT_SECTIONS = [
  'guide',
  'gateway',
  'manual',
  'deployment',
  'operations',
  'migration',
  'troubleshooting',
  'reference',
];

const listSectionMarkdown = (prefix = '') => {
  const result = [`${prefix}index.md`];
  for (const section of CONTENT_SECTIONS) {
    const dir = path.join(ROOT, prefix, section);
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) {
        result.push(`${prefix}${section}/${entry.name}`);
      }
    }
  }
  return result.sort();
};

const toCanonicalUrl = (relativePath) =>
  `${SITE_ORIGIN}/${relativePath.replace(/index\.md$/, '').replace(/\.md$/, '.html')}`;

test('deploy workflow uploads hidden files for .well-known and .nojekyll', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
  assert.match(
    workflow,
    /actions\/upload-pages-artifact@[\s\S]*?with:\s*\n(?:\s+[^\n]+\n)*?\s+include-hidden-files:\s*true\b/
  );
});

test('robots.txt advertises Content-Signal and leaves /next/ and /v1/ crawlable for noindex', { skip: channel.beta || channel.legacy }, () => {
  const robots = fs.readFileSync(path.join(ROOT, 'public/robots.txt'), 'utf8');
  assert.match(robots, /^User-agent:\s*\*\r?\nContent-Signal:\s*ai-train=yes, search=yes, ai-input=yes\b/m);
  assert.match(robots, /^Allow:\s*\/$/m);
  assert.match(robots, /^Sitemap:\s*https:\/\/cpamp-docs\.seakee\.dev\/sitemap\.xml$/m);
  assert(!/^Disallow:\s*\/next\//m.test(robots));
  assert(!/^Disallow:\s*\/v1\//m.test(robots));
});

test('Agent Skills Discovery manifest follows RFC v0.2.0 with matching SHA-256 digests', { skip: channel.beta || channel.legacy }, () => {
  const manifestPath = path.join(ROOT, 'public/.well-known/agent-skills/index.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.$schema, 'https://schemas.agentskills.io/discovery/0.2.0/schema.json');
  assert(Array.isArray(manifest.skills) && manifest.skills.length > 0);

  for (const skill of manifest.skills) {
    assert.match(skill.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.equal(skill.type, 'skill-md');
    assert.equal(skill.url, `/.well-known/agent-skills/${skill.name}/SKILL.md`);
    assert.match(skill.digest, /^sha256:[0-9a-f]{64}$/);

    const skillPath = path.join(ROOT, 'public', skill.url.slice(1));
    const bytes = fs.readFileSync(skillPath);
    const actualDigest = `sha256:${crypto.createHash('sha256').update(bytes).digest('hex')}`;
    assert.equal(skill.digest, actualDigest);

    const text = bytes.toString('utf8');
    const fmMatch = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    assert(fmMatch, `${skill.url} must start with YAML frontmatter`);
    const nameMatch = fmMatch[1].match(/^name:\s*(.+)$/m);
    const descMatch = fmMatch[1].match(/^description:\s*(.+)$/m);
    assert(nameMatch && descMatch, `${skill.url} frontmatter must define name and description`);
    assert.equal(nameMatch[1].trim(), skill.name);
    assert.equal(descMatch[1].trim(), skill.description);
    assert(text.includes('https://github.com/cpamp-hq/cpamp'), `${skill.url} must reference cpamp-hq/cpamp`);
    assert(text.includes(`${SITE_ORIGIN}/agent-deploy-v2.en.md`), `${skill.url} must reference canonical runbook URL`);
    assert(!text.includes('1.x Stable'), `${skill.url} must not reference stale 1.x Stable target`);
    assert(!text.includes('cpamp-docs.seakee.dev/next/'), `${skill.url} must not point to /next/ runbook`);
    assert(!text.includes('github.com/seakee/CPA-Manager-Plus'), `${skill.url} must not reference old repo URL`);
  }
});

test('VitePress config sets English x-default, describedby, JSON-LD, and llms build hook', { skip: channel.beta || channel.legacy }, () => {
  const config = fs.readFileSync(path.join(ROOT, '.vitepress/config.ts'), 'utf8');
  assert(config.includes("['x-default', toUrl(`en/${zhPath}`)]"));
  assert(config.includes("rel: 'describedby'"));
  assert(config.includes("href: 'https://cpamp-docs.seakee.dev/llms.txt'"));
  assert(config.includes("type: 'application/ld+json'"));
  assert(config.includes('generateLlmsArtifacts'));
  assert(config.includes('buildEnd('));
});

test('generateLlmsArtifacts emits all four llms files covering every EN and ZH page', { skip: channel.beta || channel.legacy }, async () => {
  const { generateLlmsArtifacts } = await import('../scripts/generate-llms.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpamp-docs-llms-'));
  try {
    const result = await generateLlmsArtifacts({ srcDir: ROOT, outDir: tmpDir });
    const enPages = listSectionMarkdown('en/');
    const zhPages = listSectionMarkdown('');
    assert.equal(result.enCount, enPages.length);
    assert.equal(result.zhCount, zhPages.length);
    assert.equal(enPages.length, 43);
    assert.equal(zhPages.length, 43);

    const outputs = Object.fromEntries(
      ['llms.txt', 'llms-full.txt', 'llms-zh.txt', 'llms-full-zh.txt'].map((name) => {
        const content = fs.readFileSync(path.join(tmpDir, name), 'utf8');
        assert(content.trim().length > 0, `${name} must be non-empty`);
        for (const forbidden of [
          'After connecting Manager Server',
          '连接 Manager Server 后',
          'full usage features still need Manager Server',
          '完整用量能力仍需 Manager Server',
          'remote-management.panel-repo',
        ]) {
          assert(!content.includes(forbidden), `${name} must not contain "${forbidden}"`);
        }
        return [name, content];
      })
    );

    for (const rel of enPages) {
      const url = toCanonicalUrl(rel);
      assert(outputs['llms.txt'].includes(url), `llms.txt missing ${url}`);
      assert(outputs['llms-full.txt'].includes(`URL: ${url}`), `llms-full.txt missing URL: ${url}`);
    }
    for (const rel of zhPages) {
      const url = toCanonicalUrl(rel);
      assert(outputs['llms-zh.txt'].includes(url), `llms-zh.txt missing ${url}`);
      assert(outputs['llms-full-zh.txt'].includes(`URL: ${url}`), `llms-full-zh.txt missing URL: ${url}`);
    }

    for (const stale of ['1.x Stable', '1.x 稳定版', 'v2 Beta / RC', 'github.com/seakee/CPA-Manager-Plus']) {
      assert(!outputs['llms.txt'].includes(stale), `llms.txt must not contain "${stale}"`);
      assert(!outputs['llms-zh.txt'].includes(stale), `llms-zh.txt must not contain "${stale}"`);
    }

    for (const link of [
      `${SITE_ORIGIN}/llms-full.txt`,
      `${SITE_ORIGIN}/llms-zh.txt`,
      `${SITE_ORIGIN}/llms-full-zh.txt`,
      `${SITE_ORIGIN}/.well-known/agent-skills/index.json`,
      'https://cpamp.seakee.dev/llms.txt',
      `${SITE_ORIGIN}/agent-deploy-v2.en.md`,
      `${SITE_ORIGIN}/v1/en/`,
    ]) {
      assert(outputs['llms.txt'].includes(link), `llms.txt missing ${link}`);
    }
    for (const link of [
      `${SITE_ORIGIN}/llms-full-zh.txt`,
      `${SITE_ORIGIN}/llms.txt`,
      `${SITE_ORIGIN}/agent-deploy-v2.md`,
      `${SITE_ORIGIN}/v1/`,
    ]) {
      assert(outputs['llms-zh.txt'].includes(link), `llms-zh.txt missing ${link}`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
