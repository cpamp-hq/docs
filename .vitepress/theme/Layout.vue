<script setup lang="ts">
import DefaultTheme from 'vitepress/theme';
import { useData } from 'vitepress';
import { channel } from '../channel';
const { lang } = useData();
</script>

<template>
  <DefaultTheme.Layout>
    <template v-if="channel.legacy" #layout-top>
      <div class="legacy-banner" role="status">
        <template v-if="lang.startsWith('en')">
          <strong>1.x Legacy</strong>
          <span class="legacy-note">(maint/1.14) — 90-day limited maintenance through 2027-03-30; upstream /v0/management removed 2027-01-01 UTC.</span>
          <a href="https://cpamp-docs.seakee.dev/en/">v2 docs</a>
          <span aria-hidden="true">·</span>
          <a href="https://cpamp-docs.seakee.dev/en/operations/update.html">Upgrade guide</a>
        </template>
        <template v-else>
          <strong>1.x 历史版本</strong>
          <span class="legacy-note">（maint/1.14）— 90 天有限维护至 2027-03-30；上游 /v0/management 将于 2027-01-01 UTC 移除。</span>
          <a href="https://cpamp-docs.seakee.dev/">v2 文档</a>
          <span aria-hidden="true">·</span>
          <a href="https://cpamp-docs.seakee.dev/operations/update.html">升级指南</a>
        </template>
      </div>
    </template>
  </DefaultTheme.Layout>
</template>

<style>
html:has(.legacy-banner) { --vp-layout-top-height: 40px; }
.legacy-banner {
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
  background: var(--vp-c-warning-soft, rgba(234, 179, 8, 0.14));
  color: var(--vp-c-text-1);
  font-size: 13px;
  border-bottom: 1px solid var(--vp-c-divider);
}
.legacy-banner a { color: var(--vp-c-brand-1); text-decoration: underline; flex-shrink: 0; }
.legacy-banner .legacy-note { overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 640px) {
  .legacy-banner .legacy-note { display: none; }
}
@media (max-width: 640px) {
  html:has(.legacy-banner) .VPHome .VPHero {
    padding-top: calc(var(--vp-nav-height) + var(--vp-layout-top-height) + 54px);
  }
}
</style>
