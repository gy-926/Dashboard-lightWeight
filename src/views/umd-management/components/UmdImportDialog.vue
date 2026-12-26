<script setup lang="ts">
  import { computed, ref, watchPostEffect } from 'vue';
  import { useRouter } from 'vue-router';
  import { useUmdAnalysis } from '../useUmdAnalysis';
  import { brandText, formatSize, versionText } from '../display';
  import type { WizardProps } from '../types';

  const open = defineModel<boolean>({ required: true });
  const props = defineProps<WizardProps>();
  const router = useRouter();
  const dialog = ref<HTMLDialogElement>();
  const picker = ref<HTMLInputElement>();
  const dragging = ref(false);
  const steps = computed(() => ['选择来源', '检查模块', '预览组件', props.canManage ? '完成接入' : '完成演示']);
  const {
    step, example, previewOnly, installed, remoteUrl, error, busy, file, lib, moduleKey, version, selected,
    dependencies, active, available, confirmed, current, conflict, canFinish, imported, failedPreviews,
    sandboxDocument, frameVisible, frameLoaded, previewStatus, preview, analyze, reset, finish,
  } = useUmdAnalysis(open, props);

  const title = computed(() => brandText(lib.value?.manifest.zhName || lib.value?.name));
  const allSelected = computed(() => available.value.length === selected.value.length);
  const menu = computed(() => router.hasRoute('menu-config') ? 'menu-config' : 'umd-menu-config');

  watchPostEffect(() => {
    if (open.value) dialog.value?.showModal();
    else {
      dialog.value?.close();
      dragging.value = false;
    }
  });

  function pick(files?: FileList | null) {
    dragging.value = false;
    if (!files?.length || busy.value) return;
    if (files.length !== 1) error.value = '每次只能选择一个 UMD 文件。';
    else void analyze('file', files[0]);
    if (picker.value) picker.value.value = '';
  }

  function back() {
    if (step.value === 2) reset();
    else {
      step.value = 2;
      confirmed.value = false;
      error.value = '';
    }
  }

  function close() {
    if (busy.value && step.value === 3) return;
    open.value = false;
  }

  function goToMenu() {
    close();
    void router.push({ name: menu.value });
  }
</script>

<template>
  <dialog
    ref="dialog" class="wizard" :class="{ wide: step === 3 }" aria-labelledby="wizard-title"
    @cancel.prevent="close" @click.self="close"
  >
    <div v-if="open" class="shell">
      <header>
        <h2 id="wizard-title">{{ installed ? '组件预览' : canManage ? '接入 UMD 模块' : '体验模块接入' }}</h2>
        <button class="close plain" aria-label="关闭分析弹窗" :disabled="busy && step === 3" @click="close">
          <i class="fa-solid fa-xmark" aria-hidden="true"></i>
        </button>
      </header>
      <ol v-if="!installed">
        <li v-for="(label, index) in steps" :key="label"
          :class="{ reached: step >= index + 1 }" :aria-current="step === index + 1 ? 'step' : undefined">
          <b><i v-if="step > index + 1" class="fa-solid fa-check" aria-hidden="true"></i><template v-else>{{ index + 1 }}</template></b>
          {{ label }}
        </li>
      </ol>

      <main>
        <template v-if="step === 1 && !installed">
          <input ref="picker" type="file" accept=".js" hidden @change="pick(picker?.files)" />
          <button class="drop" :class="{ dragging }" :disabled="busy" @click="picker?.click()"
            @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="pick($event.dataTransfer?.files)">
            <i class="fa-regular fa-file-code" aria-hidden="true"></i>
            <strong>拖放 UMD 文件到这里</strong>
            <span><em>选择本地文件</em> · 单个 .js 文件，最大 50 MB</span>
          </button>
          <form @submit.prevent="analyze('url')">
            <label for="umd-url">远程地址</label>
            <div class="row">
              <input id="umd-url" v-model.trim="remoteUrl" type="url" required :disabled="busy"
                placeholder="请输入远程 UMD 文件的 URL，例如: https://example.com/component.umd.js" />
              <button :disabled="busy || !remoteUrl" type="submit">读取远程文件</button>
            </div>
          </form>
          <div class="sample row">
            <div>
              <strong>没有现成的文件？</strong>
              <p>用示例组件体验完整流程，不写入服务器。</p>
            </div>
            <button class="primary" :disabled="busy" @click="analyze('example')">使用内置示例</button>
          </div>
        </template>
        <p v-if="step === 1 && busy" class="notice" role="status">
          <i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> 正在读取文件并检查组件…
        </p>

        <template v-if="step === 2 && lib">
          <h3>{{ title }}</h3>
          <p>{{ file?.name }} · {{ formatSize(file?.size) }} · {{ lib.components.length }} 个组件</p>
          <div class="fields">
            <label>模块标识<input :value="moduleKey" readonly /></label>
            <label>版本号<input v-model.trim="version" maxlength="64" :readonly="example" placeholder="例如 1.0.0" /></label>
          </div>
          <p v-if="example" class="hint">内置示例仅供体验，不上传文件，不写入服务器。</p>
          <p v-else-if="!canManage" class="hint">仅在本地检查文件，不会查询或更改服务器版本。</p>
          <p v-else-if="current">接入后将替换当前启用的版本 {{ versionText(current.version) }}，并保留历史版本。</p>
          <p v-else-if="!conflict" class="hint">未发现重复版本</p>
          <h4>运行依赖</h4>
          <div v-for="dep in dependencies" :key="dep.name" class="dependency row">
            <span>{{ dep.name }} {{ dep.range }}</span>
            <span :class="dep.blocking ? 'warning' : 'hint'">{{ dep.issue }} {{ dep.version }}</span>
          </div>
          <details>
            <summary>查看模块清单</summary>
            <pre>{{ JSON.stringify(lib.manifest, null, 2) }}</pre>
          </details>
          <p v-if="conflict" role="alert" class="warning">{{ conflict }}</p>
          <p v-if="!available.length" role="alert" class="warning">未找到可挂载的组件，请检查清单和实际导出。</p>
        </template>

        <section v-show="step === 3" class="workspace">
          <aside>
            <div class="row tools">
              <strong>{{ installed ? '组件列表' : '已选 ' + selected.length + ' / ' + available.length }}</strong>
              <button v-if="!installed" class="plain" :disabled="busy"
                @click="selected = allSelected ? [] : available.map(item => item.name)">
                {{ allSelected ? '取消全选' : '全选' }}
              </button>
            </div>
            <div class="list">
              <div v-for="item in lib?.components" :key="item.name" class="component" :class="{ active: active === item.name }">
                <input v-if="!installed" v-model="selected" type="checkbox" :value="item.name"
                  :aria-label="'选择 ' + item.name" :disabled="!item.available || busy" />
                <button class="plain" :disabled="!item.available || busy" :aria-pressed="active === item.name"
                  :title="item.description" @click="preview(item.name)">
                  <strong>{{ brandText(item.zhName) }}</strong>
                  <small v-if="item.name !== item.zhName">{{ item.name }}</small>
                  <small v-if="!item.available">未导出或名称不合法</small>
                  <small v-else-if="failedPreviews.has(item.name)" class="warning">预览失败，点击重试</small>
                </button>
              </div>
            </div>
          </aside>
          <div class="viewer">
            <div class="row tools">
              <strong>交互预览</strong>
              <span role="status">{{ previewStatus === 'loading' ? '正在加载…' : '隔离环境' }}</span>
            </div>
            <iframe v-if="frameVisible" :srcdoc="sandboxDocument" title="UMD 组件交互预览"
              sandbox="allow-scripts" referrerpolicy="no-referrer" @load="frameLoaded"></iframe>
          </div>
        </section>
        <template v-if="step === 3 && !installed">
          <p v-if="previewOnly" class="hint notice">演示模式仅在本地预览，不会写入服务器。</p>
          <label v-else class="trust">
            <input v-model="confirmed" type="checkbox" :disabled="busy" />
            我信任此文件来源，确认上传并启用该版本。已接入组件将在工作台中运行。
          </label>
          <p v-if="selected.length > 100" class="warning">单次最多可接入 100 个组件。</p>
          <p v-if="conflict && !error" role="alert" class="warning">{{ conflict }}</p>
        </template>

        <div v-if="step === 4" class="result" role="status">
          <i class="fa-regular fa-circle-check" aria-hidden="true"></i>
          <h3>{{ previewOnly ? '接入演示已完成' : '模块已接入' }}</h3>
          <p>{{ title }} · {{ versionText(version) }} · {{ imported }} 个组件</p>
          <p>{{ previewOnly ? '本次仅演示接入流程，未上传文件，未写入服务器。' : '所选组件已加入功能列表，可前往菜单配置添加入口。' }}</p>
        </div>
        <p v-if="error" role="alert" class="warning notice">{{ error }}</p>
      </main>

      <footer v-if="installed || step > 1">
        <template v-if="installed">
          <button v-if="error" @click="analyze('installed')">重试</button>
          <button @click="close">关闭</button>
        </template>
        <template v-else-if="step < 4">
          <button :disabled="busy" @click="back">上一步</button>
          <button v-if="step === 2" class="primary" :disabled="!!conflict || !available.length" @click="preview(active)">下一步，预览组件</button>
          <button v-else class="primary" :disabled="!canFinish" @click="finish">
            {{ previewOnly ? '完成演示' : busy ? '正在接入…' : '确认接入' }}
          </button>
        </template>
        <template v-else>
          <button @click="close">完成</button>
          <button v-if="canManage" class="primary" @click="goToMenu">前往菜单配置</button>
          <button v-else class="primary" @click="close(); router.push('/umd-showcase')">查看运行示例</button>
        </template>
      </footer>
    </div>
  </dialog>
</template>

<style scoped src="./umd-wizard.css"></style>
