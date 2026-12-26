<script setup lang="ts">
  import { computed } from 'vue';
  import { useRouter } from 'vue-router';
  import { useMenuStore } from '@/layouts/modules/global-menu/store';
  import ActivityList from '@/components/ActivityList.vue';
  import HomeHero from './home/components/HomeHero.vue';
  import HomeMetrics from './home/components/HomeMetrics.vue';
  import HomeRuntimePanel from './home/components/HomeRuntimePanel.vue';
  import HomeShortcuts from './home/components/HomeShortcuts.vue';
  import HomeModuleFlow from './home/components/HomeModuleFlow.vue';
  import HomeAdapters from './home/components/HomeAdapters.vue';
  import HomeArchitecture from './home/components/HomeArchitecture.vue';
  import HomeWorkspacePreview from './home/components/HomeWorkspacePreview.vue';
  import HomePlatformProofs from './home/components/HomePlatformProofs.vue';
  import HomeCallToAction from './home/components/HomeCallToAction.vue';
  import { useRuntimeOverview } from './home/useRuntimeOverview';

  defineOptions({ name: 'home' });
  const router = useRouter();
  const menu = useMenuStore();
  const { remoteLibraries, summary, failures, components } = useRuntimeOverview();
  const canConfigure = computed(() =>
    menu.visibleMenuList.some(item => item.children?.some(child => child.path === '/system/menu-config'))
  );
  const goTo = (path: string) => router.push(path);
</script>

<template>
  <div class="hub-home">
    <HomeHero :status="summary.statusLabel" @navigate="goTo" />
    <HomeMetrics :registered="summary.registeredComponentCount" :total="remoteLibraries.length"
      :loaded="summary.successful.length" :failed="failures.length" :tabs="menu.tabsList.length" />
    <div class="home-pair">
      <HomeArchitecture @navigate="goTo" />
      <HomeShortcuts />
    </div>
    <div class="home-pair">
      <HomeRuntimePanel :components="components" :failed="failures[0]?.name" :loading="summary.statusLabel === '加载中'" @navigate="goTo" />
      <ActivityList />
    </div>
    <details class="home-guide">
      <summary>开发接入指南 <i class="fas fa-chevron-down" aria-hidden="true" /></summary>
      <div class="guide-body">
        <div class="home-pair">
          <HomeModuleFlow />
          <HomePlatformProofs />
        </div>
        <HomeAdapters />
        <HomeWorkspacePreview :can-configure="canConfigure" @navigate="goTo" />
        <HomeCallToAction @navigate="goTo" />
      </div>
    </details>
  </div>
</template>

<style src="./home/common.css"></style>
