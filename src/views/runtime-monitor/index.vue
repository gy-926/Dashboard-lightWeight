<script setup lang="ts">
  import { computed, inject, onActivated, onDeactivated, ref, watch } from 'vue';
  import { useIntervalFn } from '@vueuse/core';
  import { useRuntimeMonitor, type RuntimeInstance } from '@/store/modules/runtime-monitor';
  import { formatDuration } from '@/utils/umd/showcase-trace';
  import { clock, elapsed, floatingKey, pageTypes, stateText } from './monitor';
  import InstanceTrend from './InstanceTrend.vue';
  import RuntimeEvents from './RuntimeEvents.vue';

  defineOptions({ name: 'runtime-monitor' });
  const monitor = useRuntimeMonitor();
  const floating = inject(floatingKey, ref(false));
  const now = ref(Date.now());
  const tick = () => { now.value = Date.now(); };
  const { pause, resume } = useIntervalFn(tick, 1000);
  onActivated(() => { tick(); resume(); });
  onDeactivated(() => { pause(); cancel(); });

  const readyTimes = computed(() => monitor.instances.flatMap(p =>
    p.status === 'ready' && p.loadMs != null ? [p.loadMs] : []));
  const mean = computed(() => {
    const times = readyTimes.value;
    return times.length ? formatDuration(times.reduce((total, n) => total + n, 0) / times.length) : '—';
  });
  const hits = computed(() => monitor.instances.reduce((n, p) => n + p.cacheHits, 0));
  const errors = computed(() => monitor.events.filter(event => event.kind === 'error').length);
  const filter = ref<RuntimeInstance['type'] | 'all'>('all');
  const expanded = ref('');
  const visible = computed(() => monitor.instances.filter(p => filter.value === 'all' || p.type === filter.value));
  const eventGroup = ref('all');
  const pending = ref<{ action: 'refresh' | 'close'; page: RuntimeInstance } | { action: 'clear' }>();
  const prompt = ref<HTMLDialogElement>();
  const busy = ref(false);
  const feedback = ref('');
  const failed = ref(false);

  watch(visible, pages => {
    if (!pages.some(p => p.id === expanded.value)) expanded.value = '';
  });

  function ask(request: NonNullable<typeof pending.value>) {
    pending.value = request;
    prompt.value?.showModal();
  }
  function cancel() {
    prompt.value?.close();
    pending.value = undefined;
  }
  async function manage(page: RuntimeInstance, action: 'open' | 'refresh' | 'close') {
    if (busy.value) return;
    feedback.value = '';
    busy.value = true;
    failed.value = false;
    try {
      const result = await monitor.manage(page.id, action);
      if (!result) {
        failed.value = true;
        feedback.value = '实例已变更或操作已取消，请检查当前列表。';
      } else if (action !== 'open') {
        feedback.value = page.title + (action === 'close' ? ' 已关闭。' : ' 正在重新加载，请查看就绪状态。');
      }
    } catch (error) {
      failed.value = true;
      feedback.value = error instanceof Error ? error.message : '操作未完成，请稍后重试。';
    } finally {
      busy.value = false;
    }
  }
  function confirm() {
    const request = pending.value;
    cancel();
    if (!request) return;
    if (request.action === 'clear') {
      monitor.clearHistory();
      eventGroup.value = 'all';
    } else void manage(request.page, request.action);
  }
</script>

<template>
  <section class="runtime-monitor" aria-label="运行时监控">
    <header class="monitor-header">
      <div>
        <h1>运行时监控 <span class="live">实时</span></h1>
        <p>查看当前窗口内的页面实例、缓存复用和生命周期。</p>
      </div>
      <div class="commands">
        <button class="btn" :aria-pressed="floating" @click="floating = !floating">
          <i class="far fa-window-restore" aria-hidden="true" />悬浮监控
        </button>
        <RouterLink class="btn primary" to="/runtime-lab">打开保活演示 <i class="fas fa-arrow-right" aria-hidden="true" /></RouterLink>
      </div>
    </header>

    <div class="overview">
      <div class="metrics">
        <div class="residents">
          <h2>驻留实例</h2>
          <strong>{{ monitor.instances.length }}</strong>
          <span>业务 {{ monitor.hostCount }} · 演示 {{ monitor.labCount }}</span>
        </div>
        <div class="capacity">
          <div>业务容量 <span>{{ monitor.hostCount }} / {{ monitor.limit }}</span></div>
          <div class="meter" aria-hidden="true"><i v-for="n in monitor.limit" :key="n" :class="{ used: n <= monitor.hostCount }" /></div>
          <p>演示实例不占用业务容量</p>
        </div>
        <dl class="figures">
          <div><dt>平均就绪耗时</dt><dd>{{ mean }}</dd></div>
          <div><dt>驻留实例缓存命中</dt><dd>{{ hits }} <small>次</small></dd></div>
          <div><dt>异常记录</dt><dd :class="{ warning: errors }">{{ errors }} <small>条</small></dd></div>
        </dl>
      </div>
      <InstanceTrend :history="monitor.history" :now="now" />
    </div>

    <div class="inspect-grid">
      <section class="instances">
        <header class="panel-header">
          <h2>实例列表 <span>{{ visible.length }}</span></h2>
          <select v-model="filter" aria-label="实例类型">
            <option value="all">全部类型</option>
            <option v-for="(type, key) in pageTypes" :key="key" :value="key">{{ type.name }}</option>
          </select>
        </header>
        <div v-if="feedback" class="notice" role="status" :class="{ warning: failed }">
          <span>{{ feedback }}</span><button aria-label="关闭提示" @click="feedback = ''"><i class="fas fa-xmark" /></button>
        </div>
        <div v-if="!visible.length" class="empty">
          <i class="fas fa-layer-group" aria-hidden="true" />
          <template v-if="monitor.instances.length">
            <h3>没有对应类型的实例</h3>
            <button class="link" @click="filter = 'all'">查看全部类型</button>
          </template>
          <template v-else>
            <h3>暂无驻留实例</h3>
            <p>打开保活演示，在样品登记、历史报告和消息联调之间切换，即可看到真实的页面变化。</p>
            <RouterLink class="link" to="/runtime-lab" @click="floating = true">带着悬浮监控体验 <i class="fas fa-arrow-right" /></RouterLink>
          </template>
        </div>
        <template v-else>
          <div class="instance-grid column-head" aria-hidden="true">
            <span>页面 / 来源</span><span>当前状态</span><span>就绪耗时</span><span>已驻留</span><span>操作</span>
          </div>
          <ul>
            <li v-for="item in visible" :key="item.id" class="instance" :class="{ expanded: expanded === item.id }">
              <div class="instance-grid">
                <button class="item-name" :aria-expanded="expanded === item.id" :aria-label="item.title + '实例详情'"
                  @click="expanded = expanded === item.id ? '' : item.id">
                  <i aria-hidden="true" class="fas fa-angle-right chevron" />
                  <i :class="pageTypes[item.type].icon" class="type-icon" aria-hidden="true" />
                  <span><strong>{{ item.title }}</strong>
                    <small>{{ pageTypes[item.type].name }} · {{ item.source === 'lab' ? '保活演示' : '业务页面' }}</small>
                  </span>
                </button>
                <div class="state" :class="[item.status, { active: item.active }]">
                  {{ stateText(item) }}<small v-if="item.dirty">未保存</small>
                </div>
                <span class="timing"><em>就绪</em>{{ formatDuration(item.loadMs) }}</span>
                <span class="timing"><em>驻留</em>{{ elapsed(item.createdAt, now) }}</span>
                <div class="actions">
                  <button class="link" :disabled="busy" :aria-label="'打开' + item.title" @click="manage(item, 'open')">打开</button>
                  <button :disabled="busy" :aria-label="'刷新' + item.title" title="刷新实例" @click="ask({ action: 'refresh', page: item })"><i class="fas fa-rotate-right" /></button>
                  <button :disabled="busy" :aria-label="'关闭' + item.title + '实例'" title="关闭实例" @click="ask({ action: 'close', page: item })"><i class="fas fa-xmark" /></button>
                </div>
              </div>
              <div v-if="expanded === item.id" class="detail">
                <p v-if="item.error" class="warning">{{ item.error }}</p>
                <dl>
                  <div><dt>页面路径</dt><dd>{{ item.path }}</dd></div>
                  <div><dt>创建时间</dt><dd>{{ clock(item.createdAt) }}</dd></div>
                  <div><dt>最近激活</dt><dd>{{ item.activatedAt ? clock(item.activatedAt) : '尚未激活' }}</dd></div>
                  <div v-if="item.resolveMs != null"><dt>路由解析</dt><dd>{{ formatDuration(item.resolveMs) }}</dd></div>
                  <div><dt>累计激活</dt><dd>{{ item.activations }} 次</dd></div>
                  <div><dt>缓存命中</dt><dd>{{ item.cacheHits }} 次</dd></div>
                </dl>
              </div>
            </li>
          </ul>
          <p class="legend">点击页面名称查看详情。就绪耗时从实例创建起算，包含组件或内嵌页面的加载时间。</p>
        </template>
      </section>
      <RuntimeEvents v-model="eventGroup" :events="monitor.events" @clear="ask({ action: 'clear' })" />
    </div>

    <dialog ref="prompt" aria-labelledby="confirm-label" @cancel.prevent="cancel" @click.self="cancel">
      <div class="confirm-panel">
        <template v-if="pending?.action === 'clear'">
          <h2 id="confirm-label">清空监控记录？</h2>
          <p>本窗口的事件记录和趋势历史将被清除。已打开的页面和输入内容不受影响。</p>
        </template>
        <template v-else-if="pending">
          <h2 id="confirm-label">{{ pending.action === 'close' ? '关闭' : '刷新' }}「{{ pending.page.title }}」？</h2>
          <p v-if="pending.page.dirty" class="warning">此页面有未保存的内容。</p>
          <p>{{ pending.action === 'close' ? '将释放这个实例' : '将重新加载这个实例' }}，未保存的输入将丢失。{{ pending.page.source === 'host' && pending.action === 'refresh' ? '刷新后会切换到该业务页面。' : '' }}</p>
        </template>
        <div class="commands">
          <button class="btn" autofocus @click="cancel">取消</button>
          <button class="btn primary" @click="confirm">确认{{ pending?.action === 'clear' ? '清空' : pending?.action === 'refresh' ? '刷新' : '关闭' }}</button>
        </div>
      </div>
    </dialog>
  </section>
</template>

<style src="./monitor.css" scoped></style>
