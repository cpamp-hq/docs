<script setup lang="ts">
import { onMounted } from 'vue';
import DefaultTheme from 'vitepress/theme';
import { useData } from 'vitepress';
import { channel } from '../channel';

const { lang } = useData();

function resolveSafeNextRedirect(pathname: string): { candidate: string; fallback: string } | null {
  if (pathname !== '/next' && !pathname.startsWith('/next/')) {
    return null;
  }
  let stripped = pathname.slice('/next'.length);
  while (stripped === '/next' || stripped.startsWith('/next/')) {
    stripped = stripped.slice('/next'.length);
  }
  const fallback = stripped === '/en' || stripped.startsWith('/en/') ? '/en/' : '/';
  if (!stripped || stripped === '/' || stripped === '/en' || stripped === '/en/') {
    return { candidate: fallback, fallback };
  }
  if (
    !stripped.startsWith('/') ||
    stripped.startsWith('//') ||
    /[\\\r\n\t\0]/.test(stripped) ||
    stripped.includes('://') ||
    stripped.split('/').some((seg) => seg === '..' || seg === '.')
  ) {
    return { candidate: fallback, fallback };
  }
  const normalized = stripped.length > 1 && stripped.endsWith('/') ? stripped.slice(0, -1) : stripped;
  if (!normalized.startsWith('/') || normalized.startsWith('//')) {
    return { candidate: fallback, fallback };
  }
  return { candidate: normalized, fallback };
}

onMounted(async () => {
  if (typeof window === 'undefined') return;
  const resolved = resolveSafeNextRedirect(window.location.pathname);
  if (!resolved) return;
  const { candidate, fallback } = resolved;
  const suffix = `${window.location.search}${window.location.hash}`;
  if (candidate === fallback) {
    window.location.replace(`${fallback}${suffix}`);
    return;
  }
  const candidates = candidate.endsWith('.html') ? [candidate] : [candidate, `${candidate}.html`];
  for (const target of candidates) {
    try {
      const probe = await fetch(target, { method: 'HEAD', redirect: 'manual' });
      if (probe.ok || (probe.status >= 300 && probe.status < 400)) {
        window.location.replace(`${target}${suffix}`);
        return;
      }
    } catch {
      // Try next candidate or fall back to site root
    }
  }
  window.location.replace(fallback);
});
</script>

<template>
  <DefaultTheme.Layout>
    <template v-if="channel.beta" #layout-top>
      <div class="beta-banner" role="status">
        <template v-if="lang.startsWith('en')">
          <strong>v2 Beta</strong>
          <span class="beta-note">— prerelease documentation.</span>
          <a href="https://cpamp-docs.seakee.dev/v1/en/">Read 1.x Legacy docs</a>
        </template>
        <template v-else>
          <strong>v2 Beta</strong>
          <span class="beta-note">— 预发布版本文档。</span>
          <a href="https://cpamp-docs.seakee.dev/v1/">查看 1.x 历史版本文档</a>
        </template>
      </div>
    </template>
  </DefaultTheme.Layout>
</template>

<style>
html:has(.beta-banner) { --vp-layout-top-height: 40px; }
.beta-banner {
  position: fixed;
  z-index: 40;
  inset: 0 0 auto;
  height: 40px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  overflow: hidden;
  white-space: nowrap;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-text-1);
  font-size: 13.5px;
  border-bottom: 1px solid var(--vp-c-divider);
}
.beta-banner a { color: var(--vp-c-brand-1); text-decoration: underline; }
.beta-banner .beta-note { overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 640px) {
  .beta-banner .beta-note { display: none; }
}
@media (max-width: 640px) {
  html:has(.beta-banner) .VPHome .VPHero {
    padding-top: calc(var(--vp-nav-height) + var(--vp-layout-top-height) + 54px);
  }
}
</style>
