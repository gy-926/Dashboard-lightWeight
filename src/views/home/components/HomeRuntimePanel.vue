<script setup lang="ts">
  import { ref } from 'vue';
  import { demos } from '@/utils/umd/showcase';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';

  defineProps<{
    components: Array<{ id: string; title?: string; name: string }>;
    loading: boolean;
    failed?: string;
  }>();
  const emit = defineEmits<{ navigate: [path: string] }>();
  const menu = useMenuStore();
  const preview = ref<HTMLDialogElement>();
  const showPreview = ref(false);
  const labels: Record<string, string> = {
    ThemeSwitchTest: '主题切换',
    ...Object.fromEntries(demos.map(demo => [demo.component, demo.title])),
  };

  function open(name: string) {
    if (name === 'ThemeSwitchTest') {
      showPreview.value = true;
      preview.value?.showModal();
      return;
    }
    const demo = demos.find(item => item.component === name);
    emit('navigate', demo ? '/umd-showcase?demo=' + demo.key : '/umd-management');
  }
</script>

<template>
  <section class="home-panel runtime-summary">
    <div class="home-heading">
      <h2>已注册组件</h2>
      <button class="home-link" @click="emit('navigate', '/umd-management')">管理组件库 <i class="fas fa-arrow-right" aria-hidden="true" /></button>
    </div>
    <p v-if="failed" role="alert" class="failed">{{ failed }} 加载失败，请在模块管理中检查来源。</p>
    <ul v-if="components.length" class="runtime-components">
      <li v-for="component in components" :key="component.id">
        <button @click="open(component.name)">
          <span>{{ labels[component.name] || component.title || component.name }}</span>
          <code>{{ component.name }}</code>
          <small><i class="fas fa-check" aria-hidden="true" />已注册</small>
          <i class="fas fa-chevron-right" aria-hidden="true" />
        </button>
      </li>
    </ul>
    <p v-else-if="!failed">{{ loading ? '正在加载远程组件库…' : '暂无组件清单，可在模块管理中查看来源。' }}</p>
    <dialog ref="preview" aria-label="主题切换示例" @click.self="preview?.close()" @close="showPreview = false">
      <div>
        <header class="home-heading"><h2>主题切换示例</h2>
          <button aria-label="关闭主题示例" @click="preview?.close()"><i class="fas fa-xmark" /></button>
        </header>
        <component :is="'ThemeSwitchTest'" v-if="showPreview"
          :theme="menu.theme.darkMode ? 'dark' : 'light'" @toggle-theme="menu.toggleDarkMode()" />
      </div>
    </dialog>
  </section>
</template>

<style src="../HomeRuntimePanel.css"></style>
