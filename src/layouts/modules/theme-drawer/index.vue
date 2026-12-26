<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import { useMenuStore } from '../global-menu/store';

  const visible = defineModel<boolean>({ default: false });
  const store = useMenuStore();
  const theme = computed(() => store.theme);
  const drawer = ref<HTMLDialogElement>();
  const layouts = [
    { value: 'side', label: '侧边菜单' },
    { value: 'top', label: '顶部菜单' },
    { value: 'mix', label: '混合菜单' },
  ] as const;
  const switches = [
    { key: 'darkMode', label: '暗色模式' },
    { key: 'compact', label: '紧凑模式' },
    { key: 'showTabs', label: '显示标签页' },
    { key: 'preserveHomeTab', label: '固定首页标签' },
    { key: 'showFooter', label: '显示页脚' },
  ] as const;
  const presets = [
    '#002fa7', '#3b82f6', '#10b981', '#8b5cf6', '#f59e0b',
    '#ef4444', '#ec4899', '#06b6d4', '#6366f1',
  ];
  const custom = ref(theme.value.primaryColor);
  const valid = computed(() => /^#[0-9a-f]{6}$/i.test(custom.value));

  watch(visible, open => {
    if (open) {
      custom.value = theme.value.primaryColor;
      drawer.value?.showModal();
    } else drawer.value?.close();
  });
  watch(() => theme.value.primaryColor, color => { custom.value = color; });

  function setColor(value: string) {
    custom.value = value;
    if (valid.value) store.setTheme({ primaryColor: value.toLowerCase() });
  }
</script>

<template>
  <dialog
    ref="drawer" class="theme-drawer" aria-labelledby="theme-heading"
    @click.self="visible = false" @close="visible = false"
  >
    <div class="drawer-inner">
      <header>
        <h2 id="theme-heading">主题设置</h2>
        <button class="dismiss" aria-label="关闭主题设置" @click="visible = false">
          <i class="fas fa-xmark" />
        </button>
      </header>

      <div class="drawer-body">
        <fieldset>
          <legend>布局模式</legend>
          <div class="layout-options">
            <button
              v-for="option in layouts" :key="option.value" :aria-pressed="theme.layout === option.value"
              @click="store.setTheme({ layout: option.value })"
            >
              <svg viewBox="0 0 80 52" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="78" height="50" rx="4" fill="var(--hub-paper)" stroke="var(--hub-border)" />
                <rect v-if="option.value !== 'top'" x="5" :y="option.value === 'mix' ? 15 : 5" width="15" :height="option.value === 'mix' ? 32 : 42" rx="1" fill="currentColor" />
                <rect v-if="option.value !== 'side'" x="5" y="5" width="70" height="7" rx="1" fill="currentColor" />
                <g :transform="option.value === 'top' ? 'translate(6 17)' : 'translate(25 17)'">
                  <path d="M0 2h24" stroke="var(--hub-muted)" stroke-width="3" />
                  <path :d="theme.compact ? 'M0 9h45M0 14h36M0 19h40M0 24h30' : 'M0 11h45M0 19h36M0 27h40'" stroke="var(--hub-border)" stroke-width="3" />
                </g>
              </svg>
              <span>{{ option.label }}</span>
            </button>
          </div>
          <p class="mobile-note">窄屏使用抽屉导航，所选布局在宽屏生效。</p>
        </fieldset>

        <fieldset>
          <legend>主题颜色</legend>
          <div class="presets">
            <button
              v-for="color in presets" :key="color" :style="{ '--swatch': color }"
              :aria-label="'主题颜色 ' + color" :aria-pressed="theme.primaryColor === color"
              @click="setColor(color)"
            />
          </div>
          <div class="custom-color">
            <label for="hub-custom-color">自定义颜色</label>
            <input id="hub-custom-color" type="color" :value="theme.primaryColor" @input="setColor(($event.target as HTMLInputElement).value)" />
            <input
              type="text" aria-label="主题色值" placeholder="#002fa7" spellcheck="false"
              :value="custom" :aria-invalid="!valid" :aria-describedby="!valid ? 'color-error' : undefined"
              @input="setColor(($event.target as HTMLInputElement).value)"
            />
          </div>
          <p v-if="!valid" id="color-error" role="alert">请输入以 # 开头的六位色值，例如 #002fa7。</p>
        </fieldset>

        <fieldset>
          <legend>显示设置</legend>
          <label v-for="option in switches" :key="option.key" class="switch-row">
            <span>{{ option.label }}</span>
            <input
              type="checkbox" class="sr-only" role="switch" :checked="theme[option.key]"
              @change="store.setTheme({ [option.key]: !theme[option.key] })"
            />
            <div class="switch" :class="{ 'bg-primary': theme[option.key] }" aria-hidden="true" />
          </label>
        </fieldset>
      </div>

      <footer>
        <span>设置会自动保存到本机</span>
        <button @click="visible = false">确定</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
  .theme-drawer {
    inset: 0 0 0 auto;
    width: min(100vw, 380px);
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    background: var(--hub-paper);
    color: var(--hub-ink);
    font-size: 14px;
  }
  .theme-drawer::backdrop { background: rgb(15 20 34 / 28%); }
  .drawer-inner { display: flex; flex-direction: column; height: 100%; }
  header, footer, .switch-row, .custom-color { display: flex; align-items: center; justify-content: space-between; }
  header, footer { padding: 10px 24px; flex: none; }
  header { border-bottom: 1px solid var(--hub-border); }
  h2 { font-weight: 600; font-size: 18px; }
  .dismiss { width: 44px; height: 44px; font-size: 16px; margin-right: -12px; }
  .drawer-body { flex: 1; padding: 20px 24px; overflow-y: auto; }
  fieldset + fieldset { margin-top: 24px; }
  legend { font-size: 15px; font-weight: 600; margin-bottom: 8px; }
  .layout-options { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
  .layout-options button { display: grid; justify-items: center; gap: 6px; font-size: 13px; color: var(--hub-muted); }
  .layout-options svg { width: 100%; color: var(--hub-muted); background: var(--hub-frame); border-radius: 5px; }
  .layout-options button[aria-pressed="true"] { color: var(--hub-accent); font-weight: 600; }
  .layout-options button[aria-pressed="true"] svg { color: var(--color-primary); outline: 2px solid var(--hub-accent); outline-offset: 1px; }
  .layout-options button:hover { color: var(--hub-ink); }
  .mobile-note { display: none; margin-top: 12px; font-size: 13px; color: var(--hub-muted); }
  .presets { display: flex; flex-wrap: wrap; justify-content: space-between; margin-inline: -4px; }
  .presets button { display: grid; place-items: center; min-width: 30px; height: 40px; flex: 1; }
  .presets button::after { content: ''; width: 23px; height: 23px; border-radius: 50%; background: var(--swatch); }
  .presets button[aria-pressed="true"]::after { outline: 2px solid var(--hub-ink); outline-offset: 2px; }
  .custom-color { gap: 8px; margin-top: 8px; }
  .custom-color label { margin-right: auto; }
  .custom-color input { border-radius: 6px; border: 1px solid var(--hub-border); background: var(--hub-paper); height: 38px; }
  input[type="color"] { width: 42px; padding: 2px 6px; cursor: pointer; }
  input[type="text"] { width: 104px; padding-inline: 10px; font-variant-numeric: tabular-nums; }
  [role="alert"] { margin-top: 8px; font-size: 13px; }
  .switch-row { min-height: 44px; cursor: pointer; position: relative; }
  .switch { width: 38px; height: 22px; border-radius: 12px; background: var(--hub-muted); padding: 3px; }
  .switch.bg-primary { background: var(--color-primary); outline: 1px solid var(--hub-accent); }
  .switch::before { display: block; content: ''; width: 16px; height: 16px; background: white; border-radius: 50%; }
  input:checked + .switch::before { transform: translateX(16px); }
  input:focus-visible + .switch { outline: 2px solid var(--hub-ink); outline-offset: 3px; }
  footer { border-top: 1px solid var(--hub-border); gap: 12px; padding-bottom: max(12px, env(safe-area-inset-bottom)); }
  footer span { font-size: 13px; color: var(--hub-muted); }
  footer button { min-width: 88px; min-height: 40px; background: var(--hub-ink); color: var(--hub-paper); font-weight: 500; border-radius: 6px; }
  @media (max-width: 959px) { .mobile-note { display: block; } }
  @media (prefers-reduced-motion: no-preference) {
    .switch::before { transition: transform 160ms; }
    .theme-drawer[open] { animation: drawer-in 170ms ease-out; }
    @keyframes drawer-in { from { transform: translateX(100%); } }
  }
</style>
