<script setup lang="ts">
  import { computed } from 'vue';
  import HubMark from '@/components/HubMark.vue';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { BRAND_NAME } from '@/utils/brand';
  import WorkspaceLayers from '@/components/WorkspaceLayers.vue';

  defineProps<{ title: string }>();
  const menuStore = useMenuStore();
  const isDark = computed(() => menuStore.theme.darkMode);
  const themeAction = computed(() => (isDark.value ? '切换浅色模式' : '切换深色模式'));
</script>

<template>
  <div
    class="login-page"
    :class="isDark ? 'is-dark' : 'is-light'"
  >
    <header class="auth-header">
      <div class="auth-brand">
        <HubMark class="auth-mark" />
        {{ BRAND_NAME }}
      </div>
      <button
        type="button"
        class="theme-toggle"
        :title="themeAction"
        :aria-label="themeAction"
        @click="menuStore.toggleDarkMode()"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <g v-if="isDark">
            <circle
              cx="12"
              cy="12"
              r="4"
            />
            <path
              d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"
            />
          </g>
          <path
            v-else
            d="M21 13a9 9 0 0 1-10-10A9 9 0 1 0 21 13Z"
          />
        </svg>
      </button>
    </header>

    <main class="auth-main">
      <div class="auth-intro">
        <WorkspaceLayers />
        <p class="auth-product">多标签工作台</p>
        <p class="auth-summary">
          在同一个窗口打开 Vue、UMD 和 iframe 页面，<br />切换标签时保留每个页面的编辑进度。
        </p>
      </div>
      <div class="auth-content">
        <h1>{{ title }}</h1>
        <slot />
      </div>
    </main>

    <footer class="auth-footer">
      <span>© 2026 {{ BRAND_NAME }}</span>
      <a
        href="https://github.com/gy-926/Dashboard-lightWeight/tree/Dashboard-lightWeight-Api"
        target="_blank"
        rel="noopener noreferrer"
      >
        查看项目源码
        <svg
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          aria-hidden="true"
        >
          <path d="M3.5 12.5l9-9m-8 0h8v8" />
        </svg>
      </a>
    </footer>
  </div>
</template>

<style src="../auth-shell.css"></style>
<style src="../auth-form.css"></style>
