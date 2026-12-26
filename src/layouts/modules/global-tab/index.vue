<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
  import { useRoute } from 'vue-router';
  import { onClickOutside, useEventListener, useResizeObserver } from '@vueuse/core';
  import { useMenuStore } from '../global-menu/store';
  import { useKiviiOpenTab } from '@/composables/useKiviiOpenTab';

  const store = useMenuStore();
  const route = useRoute();
  const { openPath } = useKiviiOpenTab();
  const tabs = computed(() => store.tabsList);
  const strip = ref<HTMLElement>();
  const menu = ref<HTMLElement>();
  const more = ref<HTMLButtonElement>();
  const target = ref('');
  const targetIndex = computed(() => tabs.value.findIndex(tab => tab.path === target.value));
  const active = computed(() => tabs.value.some(tab => tab.path === route.path));
  const canLeft = ref(false);
  const canRight = ref(false);
  const dragged = ref('');
  const dropIndex = ref(-1);
  const targetPinned = computed(() => store.isTabPinned(target.value));
  const tabEls = new Map<string, HTMLElement>();

  function setTabRef(el: HTMLElement | null, path: string) {
    if (el) tabEls.set(path, el);
    else tabEls.delete(path);
  }

  function updateArrows() {
    const el = strip.value;
    if (!el) return;
    canLeft.value = el.scrollLeft > 1;
    canRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
  }

  function revealTab(path: string) {
    tabEls.get(path)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    updateArrows();
  }

  useResizeObserver(strip, updateArrows);
  // 仅在外框变宽或变窄时跟随当前标签，避免滚动箭头显隐时打断手动浏览。
  useResizeObserver(() => strip.value?.parentElement, async () => {
    updateArrows();
    await nextTick();
    revealTab(route.path);
  });
  watch(() => [route.path, ...tabs.value.map(tab => tab.path)], async () => {
    closeMenu();
    await nextTick();
    revealTab(route.path);
  }, { immediate: true });

  // 原生横向滚动保留给触控，桌面按住箭头可连续滚动。
  let hold: ReturnType<typeof setInterval> | undefined;
  function scrollBy(distance: number) {
    strip.value?.scrollBy({ left: distance });
  }
  function startHold(distance: number) {
    stopHold();
    scrollBy(distance);
    hold = setInterval(() => scrollBy(distance), 180);
  }
  function stopHold() {
    clearInterval(hold);
  }
  useEventListener(window, 'pointerup', stopHold);
  useEventListener(window, 'blur', stopHold);
  onBeforeUnmount(stopHold);

  // 固定区与普通区独立排序，拖动不触发路由跳转或实例销毁。
  function canMove(path: string, index: number) {
    const destination = tabs.value[index];
    return destination && path !== destination.path && store.isTabPinned(path) === store.isTabPinned(destination.path);
  }
  function startDrag(event: DragEvent, path: string) {
    if (!event.dataTransfer) return;
    closeMenu();
    dragged.value = path;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-hub-tab', 'move');
  }
  function dragOver(event: DragEvent, index: number) {
    if (!dragged.value) return;
    const rect = strip.value?.getBoundingClientRect();
    if (rect && event.clientX < rect.left + 24) scrollBy(-18);
    if (rect && event.clientX > rect.right - 24) scrollBy(18);
    dropIndex.value = canMove(dragged.value, index) ? index : -1;
    if (dropIndex.value !== -1) event.preventDefault();
  }
  function endDrag() {
    dragged.value = '';
    dropIndex.value = -1;
  }
  function drop(index: number) {
    if (dragged.value) store.moveTab(dragged.value, index);
    endDrag();
  }
  function move(path: string, index: number) {
    if (!canMove(path, index)) return;
    store.moveTab(path, index);
    closeMenu();
    nextTick(() => tabEls.get(path)?.querySelector('button')?.focus());
  }
  function closeMenu(restoreFocus = false) {
    if (restoreFocus) tabEls.get(target.value)?.querySelector('button')?.focus();
    target.value = '';
  }
  onClickOutside(menu, () => closeMenu(), { ignore: [more] });
  useEventListener(window, 'resize', () => closeMenu());

  async function openMenu(event: MouseEvent | KeyboardEvent, path: string) {
    target.value = path;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const context = event.type === 'contextmenu' && event instanceof MouseEvent && event.clientX > 0;
    const left = context ? event.clientX : rect.left;
    const top = context ? event.clientY : rect.bottom + 3;
    await nextTick();
    const panel = menu.value;
    if (!panel) return;
    panel.style.left = Math.max(8, Math.min(left, window.innerWidth - panel.offsetWidth - 8)) + 'px';
    panel.style.top = Math.max(8, Math.min(top, window.innerHeight - panel.offsetHeight - 8)) + 'px';
    panel.querySelector('button')?.focus({ preventScroll: true });
  }
  function focusAction(direction: number) {
    const entries = Array.from(menu.value?.querySelectorAll('button:not(:disabled)') ?? []) as HTMLButtonElement[];
    if (!entries.length) return;
    const index = entries.indexOf(document.activeElement as HTMLButtonElement);
    entries[(index + direction + entries.length) % entries.length]?.focus();
  }

  type CloseAction = 'one' | 'other' | 'left' | 'right' | 'all';
  async function closeTabs(action: CloseAction, path: string) {
    closeMenu();
    const pivot = tabs.value.findIndex(tab => tab.path === path);
    if (pivot < 0) return;
    const remaining = tabs.value.filter((tab, index) => {
      if (store.isTabPinned(tab.path)) return true;
      if (action === 'one') return index !== pivot;
      if (action === 'other') return index === pivot;
      if (action === 'left') return index >= pivot;
      if (action === 'right') return index <= pivot;
      return false;
    });
    // 先让编辑器的离开守卫决定能否关闭。取消时保留整组标签及其草稿。
    if (action === 'other' || !remaining.some(tab => tab.path === route.path)) {
      const destination = remaining.find(tab => tab.path === path) ?? remaining[remaining.length - 1];
      if (!await openPath(destination?.path ?? '/blank')) return;
    }
    if (action === 'one') await store.removeTab(path);
    else if (action === 'other') await store.removeOtherTabs(path);
    else if (action === 'left') await store.removeLeftTabs(path);
    else if (action === 'right') await store.removeRightTabs(path);
    else await store.removeAllTabs();
  }
</script>

<template>
  <div class="tab-bar">
    <button
      v-show="canLeft" aria-label="向左滚动标签" class="tab-tool"
      @pointerdown.prevent="startHold(-180)" @pointerleave="stopHold" @pointercancel="stopHold"
      @click="$event.detail === 0 && scrollBy(-180)"
    ><i class="fas fa-angle-left" /></button>

    <div ref="strip" class="tab-strip" aria-label="打开的页面" @scroll.passive="updateArrows">
      <div
        v-for="(tab, index) in tabs"
        :key="tab.path"
        :ref="el => setTabRef(el as HTMLElement | null, tab.path)"
        class="tab-item"
        :class="{
          active: tab.path === route.path, pinned: store.isTabPinned(tab.path),
          dragging: dragged === tab.path, 'drop-target': dropIndex === index,
        }"
        :title="tab.title + (store.isTabDirty(tab.path) ? ' · 未保存' : '')"
        draggable="true"
        @dragstart="startDrag($event, tab.path)" @dragover="dragOver($event, index)"
        @drop.prevent="drop(index)" @dragend="endDrag"
        @click="openPath(tab.path)"
        @contextmenu.prevent="openMenu($event, tab.path)"
        @keydown.shift.f10.prevent="openMenu($event, tab.path)"
        @keydown.alt.left.prevent="move(tab.path, index - 1)"
        @keydown.alt.right.prevent="move(tab.path, index + 1)"
      >
        <button class="tab-link" :aria-current="route.path === tab.path ? 'page' : undefined">
          <i v-if="tab.icon" :class="['fas', tab.icon]" aria-hidden="true" />
          <span class="truncate">{{ tab.title }}</span>
          <span v-if="store.isTabDirty(tab.path)" class="tab-dirty" title="未保存"><span class="sr-only">未保存</span></span>
        </button>
        <button
          v-if="store.isTabPinned(tab.path)" class="tab-tool tab-pin-btn"
          :aria-label="'取消固定' + tab.title" title="取消固定"
          @click.stop="store.toggleTabPin(tab.path)"
        ><i class="fas fa-thumbtack" /></button>
        <button
          v-else class="tab-tool tab-close-btn" :aria-label="'关闭' + tab.title"
          @click.stop="closeTabs('one', tab.path)"
        ><i class="fas fa-xmark" /></button>
      </div>
    </div>

    <button
      v-show="canRight" aria-label="向右滚动标签" class="tab-tool"
      @pointerdown.prevent="startHold(180)" @pointerleave="stopHold" @pointercancel="stopHold"
      @click="$event.detail === 0 && scrollBy(180)"
    ><i class="fas fa-angle-right" /></button>
    <button
      v-if="active" ref="more" class="tab-tool" aria-label="标签操作" title="标签操作"
      :aria-expanded="Boolean(target)" @click="target ? closeMenu() : openMenu($event, route.path)"
    ><i class="fas fa-ellipsis" /></button>

    <div
      v-if="targetIndex >= 0" ref="menu" class="tab-menu" role="group" aria-label="标签操作"
      @keydown.esc.stop.prevent="closeMenu(true)"
      @keydown.down.prevent="focusAction(1)" @keydown.up.prevent="focusAction(-1)"
      @keydown.tab="closeMenu()"
      @contextmenu.prevent
    >
      <button @click="store.toggleTabPin(target); closeMenu(true)">
        <i class="fas fa-thumbtack" />{{ targetPinned ? '取消固定' : '固定标签' }}
      </button>
      <button :disabled="!canMove(target, targetIndex - 1)" @click="move(target, targetIndex - 1)">
        <i class="fas fa-arrow-left" />向左移动
      </button>
      <button :disabled="!canMove(target, targetIndex + 1)" @click="move(target, targetIndex + 1)">
        <i class="fas fa-arrow-right" />向右移动
      </button>
      <hr>
      <button :disabled="targetPinned" @click="closeTabs('one', target)"><i class="fas fa-xmark" />关闭</button>
      <button @click="closeTabs('other', target)"><i class="fas fa-arrows-left-right" />关闭其它</button>
      <button @click="closeTabs('left', target)"><i class="fas fa-angles-left" />关闭左侧</button>
      <button @click="closeTabs('right', target)"><i class="fas fa-angles-right" />关闭右侧</button>
      <button @click="closeTabs('all', target)"><i class="fas fa-minus" />关闭所有</button>
    </div>
  </div>
</template>

<style scoped>
  .tab-bar, .tab-strip, .tab-item, .tab-link { display: flex; align-items: center; height: 100%; }
  .tab-bar { color: var(--hub-muted); font-size: 14px; }
  .tab-strip { flex: 1; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .tab-strip::-webkit-scrollbar { display: none; }
  .tab-item {
    position: relative;
    flex: none;
    padding-inline: 12px 5px;
    border-block: 2px solid transparent;
    white-space: nowrap;
    cursor: grab;
    user-select: none;
  }
  .tab-link { gap: 7px; max-width: 165px; cursor: inherit; }
  .tab-link i, .tab-tool i { font-size: 12px; }
  .tab-item.active { color: var(--hub-accent); font-weight: 600; border-bottom-color: currentColor; }
  .tab-item:hover { color: var(--hub-ink); background: var(--hub-frame); }
  .tab-item.dragging { opacity: .55; }
  .tab-item.drop-target { background: var(--hub-active); outline: 1px dashed var(--hub-accent); outline-offset: -2px; }
  .tab-bar button:focus-visible { outline-offset: -2px; }
  .tab-dirty { width: 7px; height: 7px; flex: none; border-radius: 50%; background: #dd750d; }
  .tab-tool {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    flex: none;
    border-radius: 6px;
    color: var(--hub-muted);
  }
  .tab-item .tab-tool { width: 24px; height: 24px; margin-left: 4px; }
  .tab-tool:hover { background: var(--hub-active); color: var(--hub-ink); }
  .tab-pin-btn i { font-size: 11px; transform: rotate(32deg); }
  .tab-menu {
    position: fixed;
    top: 0;
    left: 0;
    z-index: 510;
    width: 156px;
    max-height: calc(100dvh - 16px);
    overflow-y: auto;
    padding: 4px;
    background: var(--hub-paper);
    color: var(--hub-ink);
    border: 1px solid var(--hub-border);
    border-radius: 8px;
    box-shadow: 0 6px 24px rgb(0 0 0 / 10%);
  }
  .tab-menu button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 34px; padding-inline: 12px; border-radius: 4px; }
  .tab-menu i { width: 14px; color: var(--hub-muted); font-size: 12px; }
  .tab-menu button:hover:not(:disabled) { background: var(--hub-active); }
  .tab-menu hr { margin: 4px; border-color: var(--hub-border); }
  .tab-menu button:disabled { opacity: .5; cursor: not-allowed; }
  @media (pointer: coarse) {
    .tab-item .tab-tool, .tab-tool { width: 36px; height: 36px; }
    .tab-menu button { min-height: 44px; }
  }
</style>
