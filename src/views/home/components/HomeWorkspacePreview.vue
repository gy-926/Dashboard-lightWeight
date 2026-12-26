<script setup lang="ts">
  import { computed, ref } from 'vue';
  import { dashboardProfiles } from '../content';

  defineProps<{ canConfigure: boolean }>();
  defineEmits<{ navigate: [path: string] }>();
  const activeDashboardIndex = ref(0);
  const currentDashboard = computed(() => dashboardProfiles[activeDashboardIndex.value]);
</script>

<template>
  <section class="home-panel workspace-sample">
    <div class="home-heading">
      <h2>工作台方案预览</h2>
      <button v-if="canConfigure" class="home-link" @click="$emit('navigate', '/system/menu-config')">
        配置工作台 <i class="fas fa-arrow-right" aria-hidden="true" />
      </button>
    </div>
    <p>切换菜单编码，预览同一套前端如何组织不同业务的导航和功能。</p>
    <div class="workspace-composer">
      <div class="workspace-profiles" role="group" aria-label="选择工作台方案">
        <button
          v-for="(profile, index) in dashboardProfiles"
          :key="profile.code"
          class="dashboard-profile"
          :aria-pressed="activeDashboardIndex === index"
          @click="activeDashboardIndex = index"
        >
          <i :class="profile.icon" aria-hidden="true" />
          <span>
            <strong>{{ profile.name }}</strong>
            <small>{{ profile.description }}</small>
          </span>
          <i class="fas fa-chevron-right ml-auto" aria-hidden="true" />
        </button>
      </div>

      <div class="workspace-preview" aria-live="polite">
        <div class="dashboard-preview-heading">
          <h3>{{ currentDashboard.name }}</h3>
          <code title="uiGlobalConfig.InternalCode">{{ currentDashboard.code }}</code>
        </div>
        <div class="preview-items">
          <span>导航菜单</span>
          <ul>
            <li v-for="menu in currentDashboard.menus" :key="menu">{{ menu }}</li>
          </ul>
        </div>
        <div class="preview-items">
          <span>首页内容</span>
          <ul>
            <li v-for="widget in currentDashboard.widgets" :key="widget">{{ widget }}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style src="../HomeWorkspacePreview.css"></style>
