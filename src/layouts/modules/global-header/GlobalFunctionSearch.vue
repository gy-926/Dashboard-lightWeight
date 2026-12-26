<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import { useEventListener } from '@vueuse/core';
  import { useMenuStore } from '../global-menu/store';
  import type { MenuItem } from '../global-menu/types';
  import { useKiviiOpenTab } from '@/composables/useKiviiOpenTab';

  const emit = defineEmits<{ refresh: []; settings: [] }>();
  const route = useRoute();
  const store = useMenuStore();
  const { openMenuItem } = useKiviiOpenTab();
  const dialog = ref<HTMLDialogElement>();
  const input = ref<HTMLInputElement>();
  const keyword = ref('');
  const index = ref(0);
  const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';

  type Entry = {
    title: string;
    icon: string;
    group: string;
    hint?: string;
    item?: MenuItem;
    run?: () => void;
  };
  function collect(items: MenuItem[], parents: string[] = []): Entry[] {
    return items.flatMap(item => {
      if (item.children?.length) return collect(item.children, [...parents, item.title]);
      return [{ item, title: item.title, icon: item.icon || 'fa-file', hint: parents.join(' / '), group: '功能' }];
    });
  }
  const pages = computed(() => collect(store.visibleMenuList));
  const commands = computed<Entry[]>(() => {
    const items: Entry[] = [];
    function add(title: string, icon: string, run: () => void) {
      items.push({ title, icon, run, group: '快捷操作' });
    }
    if (store.tabsList.some(tab => tab.path === route.path)) {
      add('刷新当前页', 'fa-rotate-right', () => emit('refresh'));
      if (store.theme.showTabs) {
        add(store.isTabPinned(route.path) ? '取消固定当前标签' : '固定当前标签',
          'fa-thumbtack', () => store.toggleTabPin(route.path));
      }
    }
    add(store.theme.darkMode ? '切换浅色模式' : '切换暗色模式', store.theme.darkMode ? 'fa-sun' : 'fa-moon', store.toggleDarkMode);
    add('主题设置', 'fa-palette', () => emit('settings'));
    return items;
  });
  const results = computed<Entry[]>(() => {
    const query = keyword.value.trim().toLowerCase();
    if (!query) {
      const recent = store.recentItems.slice(0, 5);
      const suggestions = recent.length ? collect(recent) :
        pages.value.filter(page => page.item?.path !== route.path).slice(0, 4);
      return [
        ...suggestions.map(entry => ({ ...entry, group: recent.length ? '最近访问' : '常用入口' })),
        ...commands.value,
      ];
    }
    const words = query.split(/\s+/);
    return [...pages.value, ...commands.value].filter(entry => {
      const text = [entry.title, entry.hint, entry.item?.path, entry.item?.key, entry.item?.description]
        .join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  });

  watch(results, () => {
    index.value = 0;
    dialog.value?.querySelector('.search-results')?.scrollTo(0, 0);
  });
  function open() {
    if (document.querySelector('dialog[open]') && !dialog.value?.open) return;
    dialog.value?.showModal();
    input.value?.focus();
    input.value?.select();
  }
  function reset() {
    keyword.value = '';
    index.value = 0;
  }
  async function choose(entry?: Entry) {
    if (!entry) return;
    if (entry.item) {
      if (await openMenuItem(entry.item)) dialog.value?.close();
    } else {
      dialog.value?.close();
      entry.run?.();
    }
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.isComposing || event.keyCode === 229) return;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      open();
    }
    if (!dialog.value?.open || !results.value.length || event.target !== input.value) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      void choose(results.value[index.value]);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const count = results.value.length;
      index.value = (index.value + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
      nextTick(() => dialog.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
    }
  }
  useEventListener(window, 'keydown', onKeydown);
</script>

<template>
  <button
    class="search-trigger" title="搜索功能 (Ctrl/⌘ K)" aria-label="搜索功能"
    aria-haspopup="dialog" aria-keyshortcuts="Control+k Meta+k" @click="open"
  >
    <i class="fas fa-magnifying-glass" />
    <span>搜索功能</span><kbd>{{ shortcut }}</kbd>
  </button>
  <dialog ref="dialog" class="search-dialog" aria-label="搜索功能" @click.self="dialog?.close()" @close="reset">
    <div class="search-panel">
      <div class="search-field">
        <i class="fas fa-magnifying-glass" />
        <input
          ref="input" v-model="keyword" role="combobox" aria-label="搜索功能或快捷操作"
          aria-autocomplete="list" aria-controls="hub-results" aria-expanded="true"
          :aria-activedescendant="results.length ? 'hub-result-' + index : undefined"
          placeholder="搜索功能、路径或快捷操作" autocomplete="off" autofocus
        />
        <button class="search-dismiss" aria-label="关闭搜索" @click="dialog?.close()"><i class="fas fa-xmark" /></button>
      </div>
      <div id="hub-results" class="search-results" role="listbox" aria-label="搜索结果">
        <template v-for="(entry, i) in results" :key="entry.item?.path || entry.title">
          <div v-if="entry.group !== results[i - 1]?.group" class="search-group" role="presentation">
            {{ entry.group }}
          </div>
          <button
            :id="'hub-result-' + i" role="option" :aria-selected="index === i"
            class="search-result" tabindex="-1" @pointermove="index = i"
            @mousedown.prevent @click="choose(entry)"
          >
            <i :class="['fas', entry.icon]" />
            <span class="truncate">{{ entry.title }}</span>
            <span v-if="entry.item" class="search-path truncate">{{ entry.hint || entry.item.path }}</span>
            <i v-else class="fas fa-arrow-right" />
          </button>
        </template>
        <p v-if="!results.length" class="search-empty" role="status">没有匹配的功能或操作</p>
      </div>
      <footer><span>↑ ↓ 选择</span><span>Enter 打开</span><span>Esc 关闭</span></footer>
    </div>
  </dialog>
</template>

<style scoped>
  .search-trigger { display: flex; align-items: center; gap: 9px; padding: 0 8px; }
  .search-trigger span { font-size: 14px; }
  .search-trigger kbd { font: inherit; font-size: 12px; padding: 1px 5px; border-radius: 4px; border: 1px solid var(--hub-border); }
  .search-dialog {
    margin: min(12dvh, 100px) auto 0;
    padding: 0;
    width: min(560px, calc(100vw - 24px));
    max-width: none;
    max-height: 80dvh;
    border-radius: 12px;
    background: var(--hub-paper);
    color: var(--hub-ink);
    font-size: 14px;
  }
  .search-dialog::backdrop { background: rgb(15 20 34 / 35%); }
  .search-panel { display: flex; flex-direction: column; max-height: 80dvh; }
  .search-field { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--hub-border); padding: 6px 8px 6px 20px; }
  .search-field input { flex: 1; min-width: 0; height: 44px; outline: none; background: transparent; font-size: 16px; }
  .search-field input::placeholder, .search-field i, .search-path, .search-result i, .search-group, .search-empty, footer { color: var(--hub-muted); }
  .search-dismiss { width: 44px; height: 44px; }
  .search-results { padding: 0 8px 10px; overflow-y: auto; overscroll-behavior: contain; }
  .search-group { padding: 14px 12px 5px; font-size: 13px; }
  .search-result { display: flex; align-items: center; gap: 12px; width: 100%; padding: 0 12px; height: 42px; border-radius: 6px; }
  .search-result > i { width: 16px; }
  .search-result > :last-child { margin-left: auto; max-width: 42%; font-size: 13px; }
  .search-result[aria-selected="true"] { background: var(--hub-active); }
  .search-result[aria-selected="true"] i { color: var(--hub-accent); }
  .search-empty { text-align: center; padding: 36px 12px; }
  footer { display: flex; gap: 20px; padding: 12px 20px; font-size: 12px; border-top: 1px solid var(--hub-border); }
  @media (max-width: 1199px) {
    .search-trigger span, .search-trigger kbd { display: none; }
  }
  @media (max-width: 959px) {
    .search-dialog { margin-top: 12px; }
    .search-dialog, .search-panel { max-height: calc(100dvh - 24px); }
    .search-result { height: 46px; }
    footer { display: none; }
  }
</style>
