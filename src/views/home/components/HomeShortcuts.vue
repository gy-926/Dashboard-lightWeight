<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import { useCurrentUser } from '@/api/nest-client';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import { flattenMenu } from '@/layouts/modules/global-menu/types';
  import { useKiviiOpenTab } from '@/composables/useKiviiOpenTab';

  const menu = useMenuStore();
  const user = useCurrentUser();
  const { openMenuItem } = useKiviiOpenTab();
  const modes = ['快捷入口', '最近访问', '我的收藏'];
  const selected = ref(0);
  const favorites = ref<string[]>([]);
  const storageKey = computed(() => user.value ? 'hub-favorites:' + location.pathname + ':' + user.value.id : '');
  watch(storageKey, key => {
    favorites.value = [];
    if (!key) return;
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(value)) favorites.value = value.filter(item => typeof item === 'string');
    } catch { /* 浏览器禁用了本地存储时，收藏只在内存中保留。 */ }
  }, { immediate: true });
  const pages = computed(() => flattenMenu(menu.visibleMenuList).filter(item => !item.children?.length && item.path !== '/home'));
  const items = computed(() => {
    if (selected.value === 1) return menu.recentItems;
    if (selected.value === 2) return pages.value.filter(item => favorites.value.includes(item.path));
    return pages.value;
  });
  function toggle(path: string) {
    favorites.value = favorites.value.includes(path)
      ? favorites.value.filter(item => item !== path) : [...favorites.value, path];
    if (storageKey.value) {
      try { localStorage.setItem(storageKey.value, JSON.stringify(favorites.value)); } catch { /* 内存收藏仍可使用。 */ }
    }
  }
</script>

<template>
  <section class="home-panel shortcuts" aria-label="工作台快捷导航">
    <div class="shortcut-modes" role="group" aria-label="切换入口列表">
      <button v-for="(title, i) in modes" :key="title" :aria-pressed="selected === i" @click="selected = i">{{ title }}</button>
    </div>
    <ul v-if="items.length">
      <li v-for="item in items" :key="item.path">
        <button class="open-shortcut" @click="openMenuItem(item)">
          <i class="fas" :class="item.icon || 'fa-file-lines'" aria-hidden="true" /><span>{{ item.title }}</span>
        </button>
        <button class="star" :aria-pressed="favorites.includes(item.path)" :aria-label="'收藏' + item.title"
          :title="favorites.includes(item.path) ? '取消收藏' : '添加到收藏'" @click="toggle(item.path)">
          <i class="fa-star" :class="favorites.includes(item.path) ? 'fas' : 'far'" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else>{{ selected === 2 ? '在快捷入口点亮星标，就能在这里快速打开页面。' : '还没有访问记录。' }}</p>
  </section>
</template>

<style scoped>
  .shortcuts { --item: 45px; padding-block: 12px; }
  .shortcut-modes { display: flex; gap: clamp(14px, 2.1cqw, 32px); border-bottom: 1px solid var(--hub-border); }
  .shortcut-modes button { height: 42px; font-size: 14px; color: var(--hub-muted); border-bottom: 2px solid transparent; }
  .shortcut-modes button[aria-pressed=true] { color: var(--hub-accent); font-weight: 650; border-color: currentColor; }
  ul { max-height: calc(var(--item) * 4); overflow: auto; margin: 6px -6px 0; }
  li, .open-shortcut { display: flex; align-items: center; }
  li { border-radius: 6px; height: var(--item); }
  li:hover { background: var(--home-raised); }
  .open-shortcut { flex: 1 1 auto; gap: 12px; height: 100%; min-width: 0; padding: 0 7px; }
  .open-shortcut i { color: var(--hub-accent); font-size: 15px; }
  .open-shortcut span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .star { color: var(--hub-muted); flex: 0 0 40px; height: 100%; }
  .star i { font-size: 14px; }
  .star[aria-pressed=true], .star:hover { color: #cd7907; }
  p { margin-top: 26px; }
  html[data-density="compact"] .shortcuts { --item: 40px; }
</style>
