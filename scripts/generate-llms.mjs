import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SITE_ORIGIN = 'https://cpamp-docs.seakee.dev';

export const SECTION_ORDER = [
  'guide',
  'gateway',
  'manual',
  'deployment',
  'operations',
  'migration',
  'troubleshooting',
  'reference',
];

export const SECTION_LABELS = {
  guide: { zh: '开始使用', en: 'Get started' },
  gateway: { zh: 'CPA 网关', en: 'CPA Gateway' },
  manual: { zh: '功能手册', en: 'Manual' },
  deployment: { zh: '安装部署', en: 'Deployment' },
  operations: { zh: '运维', en: 'Operations' },
  migration: { zh: '迁移', en: 'Migration' },
  troubleshooting: { zh: '排障', en: 'Troubleshooting' },
  reference: { zh: '参考', en: 'Reference' },
};

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const compareNames = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const toCanonicalUrl = (relativePath) =>
  `${SITE_ORIGIN}/${relativePath.replace(/index\.md$/, '').replace(/\.md$/, '.html')}`;

const unquoteYamlScalar = (value) => {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const parseFrontmatter = (raw) => {
  const normalized = raw.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) {
    return { data: {}, body: normalized };
  }
  const data = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.+)$/);
    if (!kv) continue;
    const key = kv[1];
    if (key === 'title' || key === 'description') {
      data[key] = unquoteYamlScalar(kv[2]);
    }
  }
  return { data, body: normalized.slice(match[0].length) };
};

const stripInlineMarkdown = (text) =>
  text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const truncate = (text, maxLength = 220) => {
  if (text.length <= maxLength) return text;
  const slice = text.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cutoff = lastSpace >= maxLength * 0.7 ? slice.slice(0, lastSpace) : slice;
  return `${cutoff.replace(/[,;:\s]+$/, '')}…`;
};

const extractTitle = (frontmatterTitle, body, relativePath) => {
  if (frontmatterTitle) return frontmatterTitle;
  const headingMatch = body.match(/^#\s+(.+)$/m);
  if (headingMatch) return stripInlineMarkdown(headingMatch[1]);
  return path.basename(relativePath, '.md');
};

const extractDescription = (frontmatterDescription, body) => {
  if (frontmatterDescription) return frontmatterDescription;
  const lines = body.split('\n');
  let inCodeFence = false;
  let inHtmlBlock = false;
  const paragraphLines = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^```/.test(line)) {
      inCodeFence = !inCodeFence;
      if (paragraphLines.length) break;
      continue;
    }
    if (inCodeFence) continue;
    if (/^<(script|style|figure)\b/i.test(line)) {
      if (!/<\/(script|style|figure)>/i.test(line)) inHtmlBlock = true;
      continue;
    }
    if (inHtmlBlock) {
      if (/<\/(script|style|figure)>/i.test(line)) inHtmlBlock = false;
      continue;
    }
    if (!line) {
      if (paragraphLines.length) break;
      continue;
    }
    if (
      line.startsWith('#') ||
      line.startsWith('|') ||
      line.startsWith('>') ||
      line.startsWith(':::') ||
      line.startsWith('<!--') ||
      /^[-*+]\s/.test(line) ||
      /^\d+\.\s/.test(line) ||
      /^<\/?[a-zA-Z]/.test(line)
    ) {
      if (paragraphLines.length) break;
      continue;
    }
    paragraphLines.push(line);
  }

  return truncate(stripInlineMarkdown(paragraphLines.join(' ')));
};

const resolveDocLink = (href, pageRelativePath) => {
  if (/^https?:\/\//i.test(href) || href.startsWith('#') || href.startsWith('mailto:')) {
    return href;
  }
  const pageDir = path.posix.dirname(pageRelativePath);
  const resolved = path.posix.normalize(path.posix.join(pageDir === '.' ? '' : pageDir, href));
  return `${SITE_ORIGIN}/${resolved.replace(/^\//, '')}`;
};

const cleanHtmlSegment = (segment, pageRelativePath) =>
  segment
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi, '')
    .replace(/[ \t]*<h3\b[^>]*>([\s\S]*?)<\/h3>[ \t]*/gi, (_, inner) => `\n### ${inner.trim()}\n`)
    .replace(/[ \t]*<p\b[^>]*>([\s\S]*?)<\/p>[ \t]*/gi, (_, inner) => `\n${inner.trim()}\n`)
    .replace(/[ \t]*<li\b[^>]*>([\s\S]*?)<\/li>[ \t]*\n?/gi, (_, inner) => `- ${inner.trim()}\n`)
    .replace(
      /^[ \t]*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gim,
      (_, href, text) => `[${text.trim()}](${resolveDocLink(href, pageRelativePath)})`
    )
    .replace(
      /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_, href, text) => `[${text.trim()}](${resolveDocLink(href, pageRelativePath)})`
    )
    .replace(/[ \t]*<\/?(?:div|section|ul|ol)\b[^>]*>[ \t]*/gi, '\n')
    .replace(/[ \t]+\n/g, '\n');

const cleanBodyForFullOutput = (body, title, pageRelativePath) => {
  const parts = body.split(/(```[\s\S]*?```)/g);
  const cleaned = parts
    .map((part, index) => (index % 2 === 1 ? part : cleanHtmlSegment(part, pageRelativePath)))
    .join('')
    .replace(/^\s+/, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  const lines = cleaned.split('\n');
  if (lines.length && lines[0].startsWith('# ')) {
    const firstHeading = stripInlineMarkdown(lines[0].slice(2));
    if (firstHeading === title) {
      lines.shift();
      while (lines.length && !lines[0].trim()) lines.shift();
    }
  }

  return lines.join('\n').trim();
};

const discoverPages = (srcDir, locale) => {
  const prefix = locale === 'en' ? 'en/' : '';
  const pages = [];

  const addPage = (section, relativePath) => {
    const absolutePath = path.join(srcDir, relativePath);
    const raw = readFileSync(absolutePath, 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const title = extractTitle(data.title, body, relativePath);
    const description = extractDescription(data.description, body);
    const url = toCanonicalUrl(relativePath);
    const cleanedBody = cleanBodyForFullOutput(body, title, relativePath);
    pages.push({ section, relativePath, url, title, description, body: cleanedBody });
  };

  addPage('home', `${prefix}index.md`);

  for (const section of SECTION_ORDER) {
    const sectionDir = path.join(srcDir, prefix, section);
    let entries;
    try {
      entries = readdirSync(sectionDir, { withFileTypes: true });
    } catch (error) {
      if (error && error.code === 'ENOENT') continue;
      throw error;
    }
    const mdFiles = entries
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .map((entry) => entry.name)
      .sort(compareNames);
    for (const fileName of mdFiles) {
      addPage(section, `${prefix}${section}/${fileName}`);
    }
  }

  return pages;
};

const renderPageListLine = (page) =>
  page.description ? `- [${page.title}](${page.url}): ${page.description}` : `- [${page.title}](${page.url})`;

const buildEnglishIndex = (pages) => {
  const homePage = pages.find((page) => page.section === 'home');
  const lines = [
    '# CPA Manager Plus Docs',
    '',
    '> Official 1.x Stable documentation index for CPA Manager Plus (CPAMP), the self-hosted CPA / CLIProxyAPI management panel for gateway administration, request monitoring, cost analytics, quotas, account health, plugins, deployment, and operations.',
    '',
    '## Product Boundary',
    '',
    '- **CPAMP Lightweight Panel**: Single-file UI hosted directly by CPA on `:8317/management.html` by setting `panel-github-repository` to `https://github.com/seakee/CPA-Manager-Plus`. Requires no Manager Server, SQLite database, extra container, or new port.',
    '- **CPAMP Full Mode**: Manager Server with local SQLite (`usage.sqlite` and `data.key`) on `:18317/management.html`, installed via Docker or native package. Adds persistent request history, cost analytics, model pricing, server-side Codex/xAI inspection, quota cooldowns, and account action queues.',
    '- **Live Demo**: `https://cpamp-demo.seakee.dev/` previews the UI with fictional data only. It is not a deployment or runtime mode and cannot connect to a real CPA instance.',
    '- **v2 Beta / RC**: For CPAMP v2 Beta/RC automated deployment and controlled 1.x upgrades, use the dedicated runbook at `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md` (Chinese: `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md`).',
    '',
    '## Machine-Readable Resources',
    '',
    `- [Complete English documentation](${SITE_ORIGIN}/llms-full.txt): All ${pages.length} English documentation pages concatenated in Markdown.`,
    `- [Chinese documentation index](${SITE_ORIGIN}/llms-zh.txt): Curated Chinese index of all ${pages.length} documentation pages.`,
    `- [Complete Chinese documentation](${SITE_ORIGIN}/llms-full-zh.txt): All ${pages.length} Chinese documentation pages concatenated in Markdown.`,
    `- [Agent Skills Discovery](${SITE_ORIGIN}/.well-known/agent-skills/index.json): RFC v0.2.0 skill manifest for CPAMP 1.x documentation.`,
    '- [CPAMP Website AI index](https://cpamp.seakee.dev/llms.txt): Product overview and ecosystem links.',
    `- [v2 Beta AI Agent Runbook (EN)](${SITE_ORIGIN}/next/agent-deploy-v2.en.md): Deployment and upgrade runbook for v2 Beta/RC.`,
    `- [Sitemap](${SITE_ORIGIN}/sitemap.xml): XML sitemap of indexed documentation pages.`,
    '',
    '## Home',
    '',
    ...(homePage ? [renderPageListLine(homePage)] : []),
  ];

  for (const section of SECTION_ORDER) {
    const sectionPages = pages.filter((page) => page.section === section);
    if (!sectionPages.length) continue;
    lines.push('', `## ${SECTION_LABELS[section].en}`, '');
    for (const page of sectionPages) {
      lines.push(renderPageListLine(page));
    }
  }

  return `${lines.join('\n')}\n`;
};

const buildChineseIndex = (pages) => {
  const homePage = pages.find((page) => page.section === 'home');
  const lines = [
    '# CPA Manager Plus 使用文档',
    '',
    '> CPA Manager Plus（CPAMP）1.x 稳定版官方使用文档索引：覆盖自托管 CPA / CLIProxyAPI 管理面板的安装部署、网关配置、请求监控、成本分析、配额、账号健康、插件与运维排障。',
    '',
    '## 产品模式边界',
    '',
    '- **CPAMP 轻量面板**：通过 CPA 的 `panel-github-repository` 指向 `https://github.com/seakee/CPA-Manager-Plus`，直接由 CPA 在 `:8317/management.html` 托管单文件界面；无需 Manager Server、SQLite、额外容器或新端口。',
    '- **CPAMP 完整模式**：通过 Docker 或原生包运行 Manager Server + 本地 SQLite（`usage.sqlite` 与 `data.key`），访问入口为 `:18317/management.html`，提供请求历史、成本分析、模型价格、服务端 Codex/xAI 巡检、配额冷却和账号处理队列。',
    '- **在线演示**：`https://cpamp-demo.seakee.dev/` 仅用于浏览虚构数据界面，不是部署或运行模式，不能连接或管理真实 CPA。',
    '- **v2 Beta / RC**：如需部署 v2 Beta/RC 或受控升级 1.x，请阅读 `https://cpamp-docs.seakee.dev/next/agent-deploy-v2.md`（英文版：`https://cpamp-docs.seakee.dev/next/agent-deploy-v2.en.md`）。',
    '',
    '## 机器可读索引与资源',
    '',
    `- [完整中文文档](${SITE_ORIGIN}/llms-full-zh.txt)：汇总全部 ${pages.length} 篇中文文档全文。`,
    `- [英文文档索引](${SITE_ORIGIN}/llms.txt)：全部 ${pages.length} 篇英文文档结构化索引。`,
    `- [完整英文文档](${SITE_ORIGIN}/llms-full.txt)：汇总全部 ${pages.length} 篇英文文档全文。`,
    `- [Agent Skills Discovery](${SITE_ORIGIN}/.well-known/agent-skills/index.json)：RFC v0.2.0 技能发现清单。`,
    '- [CPAMP 官网索引](https://cpamp.seakee.dev/llms.txt)：产品概览与生态入口。',
    `- [v2 Beta AI Agent 运行手册（中文）](${SITE_ORIGIN}/next/agent-deploy-v2.md)：v2 Beta/RC 部署与升级手册。`,
    `- [站点地图](${SITE_ORIGIN}/sitemap.xml)：已收录文档页面 XML 站点地图。`,
    '',
    '## 首页',
    '',
    ...(homePage ? [renderPageListLine(homePage)] : []),
  ];

  for (const section of SECTION_ORDER) {
    const sectionPages = pages.filter((page) => page.section === section);
    if (!sectionPages.length) continue;
    lines.push('', `## ${SECTION_LABELS[section].zh}`, '');
    for (const page of sectionPages) {
      lines.push(renderPageListLine(page));
    }
  }

  return `${lines.join('\n')}\n`;
};

const buildFullDocument = (pages, locale) => {
  const header =
    locale === 'en'
      ? [
          '# CPA Manager Plus Docs — Full English Documentation',
          '',
          `> Complete 1.x Stable English documentation (${pages.length} pages). Index: ${SITE_ORIGIN}/llms.txt`,
        ]
      : [
          '# CPA Manager Plus 使用文档 — 完整中文文档',
          '',
          `> 1.x 稳定版完整中文文档汇总（共 ${pages.length} 篇）。索引：${SITE_ORIGIN}/llms-zh.txt`,
        ];

  const blocks = [header.join('\n')];
  for (const page of pages) {
    blocks.push(
      ['---', '', `# ${page.title}`, '', `URL: ${page.url}`, '', page.body].join('\n').trim()
    );
  }
  return `${blocks.join('\n\n')}\n`;
};

/**
 * Generate llms.txt, llms-full.txt, llms-zh.txt, and llms-full-zh.txt.
 * @param {{ srcDir: string, outDir: string }} options
 */
export async function generateLlmsArtifacts({ srcDir, outDir }) {
  mkdirSync(outDir, { recursive: true });
  const enPages = discoverPages(srcDir, 'en');
  const zhPages = discoverPages(srcDir, 'zh');

  const files = {
    'llms.txt': buildEnglishIndex(enPages),
    'llms-full.txt': buildFullDocument(enPages, 'en'),
    'llms-zh.txt': buildChineseIndex(zhPages),
    'llms-full-zh.txt': buildFullDocument(zhPages, 'zh'),
  };

  for (const [fileName, content] of Object.entries(files)) {
    writeFileSync(path.join(outDir, fileName), content, 'utf8');
  }

  return {
    enCount: enPages.length,
    zhCount: zhPages.length,
    files: Object.fromEntries(
      Object.entries(files).map(([name, content]) => [name, Buffer.byteLength(content, 'utf8')])
    ),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const readArg = (flag, fallback) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] ? path.resolve(args[idx + 1]) : fallback;
  };
  const srcDir = readArg('--src', repoRoot);
  const outDir = readArg('--out', path.join(repoRoot, '.vitepress/dist'));
  const result = await generateLlmsArtifacts({ srcDir, outDir });
  console.log(JSON.stringify(result, null, 2));
}
