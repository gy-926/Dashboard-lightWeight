<script setup lang="ts">
  import { computed, ref, watch } from 'vue';
  import type { UmdVersionRecord } from '@/api/dashboard-functions';
  import { formatSize, formatDate, versionText } from '../display';

  const props = defineProps<{
    versions: UmdVersionRecord[];
    busy: boolean;
  }>();
  const emit = defineEmits<{ activate: [item: UmdVersionRecord] }>();
  const choice = ref('');
  const current = computed(() => props.versions.find(item => item.is_current));
  watch(() => props.versions, () => { choice.value = ''; });
  function confirm(item: UmdVersionRecord) {
    choice.value = '';
    emit('activate', item);
  }
</script>

<template>
  <section>
    <h3>版本记录 <span>{{ versions.length }}</span></h3>
    <p v-if="!versions.length">服务器没有该模块的版本记录。</p>
    <ul>
      <li v-for="item in versions" :key="item.id">
        <div class="version-item">
          <div>
            <strong>{{ versionText(item.version) }}</strong>
            <span v-if="item.is_current" class="current">当前版本</span>
            <span v-if="!item.file_available" class="missing">文件缺失</span>
            <p>{{ item.original_name }} · {{ formatSize(item.size) }}</p>
            <p>{{ formatDate(item.created_at) }}</p>
          </div>
          <button
            v-if="!item.is_current && item.file_available && choice !== item.id" class="link"
            :disabled="busy" @click="choice = item.id"
          >启用版本</button>
        </div>
        <details v-if="item.sha256">
          <summary>SHA-256 · {{ item.sha256.slice(0, 12) }}…</summary>
          <code>{{ item.sha256 }}</code>
        </details>
        <p v-if="!item.file_available" class="missing">原始文件缺失或大小不匹配，请恢复文件或重新导入新版本。</p>
        <div v-if="choice === item.id" class="confirmation" role="group" aria-label="确认启用版本">
          <strong>确认启用 {{ versionText(item.version) }}？</strong>
          <p>{{ current ? '当前启用 ' + versionText(current.version) + '。' : '' }}此操作会更新关联功能的运行地址，并在当前浏览器加载该版本。</p>
          <button :disabled="busy" @click="choice = ''">取消</button>
          <button :disabled="busy" class="link" @click="confirm(item)">确认启用</button>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
  li { padding: 12px 0; }
  li + li { border-top: 1px solid var(--hub-border); }
  .version-item { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  p, details, span { font-size: 13px; color: var(--hub-muted); margin-top: 4px; }
  span { margin-left: 8px; }
  summary { cursor: pointer; width: fit-content; }
  code { display: block; margin-top: 6px; }
  .current, .link { color: var(--hub-accent); }
  .missing { color: var(--danger); }
  .link { flex-shrink: 0; font-weight: 550; }
  button { min-height: 38px; }
  .confirmation { padding: 14px 16px 6px; background: var(--hub-frame); border-radius: 8px; margin-top: 12px; }
  .confirmation button { margin: 5px 20px 0 0; }
</style>
