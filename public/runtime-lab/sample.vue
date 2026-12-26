<script setup>
import { computed, inject, ref, watch } from 'vue'

const onDirty = inject(Symbol.for('gavinyin.lab.dirty'), null)
const blank = () => ({ name: '', item: '', note: '' })
const sample = ref(blank())
const dirty = computed(() => Boolean(sample.value.name || sample.value.item || sample.value.note))

watch(dirty, value => {
  if (typeof onDirty === 'function') onDirty(value)
}, { flush: 'sync' })

function fillExample() {
  sample.value = { name: '棉织物', item: '纤维含量', note: '核对样品标签与报告中的纤维成分。' }
}

function clearSample() {
  sample.value = blank()
}
</script>

<template>
  <form class="lab-sample" autocomplete="off" @submit.prevent>
    <header>
      <h2>样品登记</h2>
      <button type="button" class="example" @click="fillExample">填入示例</button>
    </header>
    <div class="fields">
      <label>
        样品名称
        <input v-model="sample.name" name="sampleName" placeholder="例如，棉织物" />
      </label>
      <label>
        检测项目
        <input v-model="sample.item" name="testItem" placeholder="例如，纤维含量" />
      </label>
    </div>
    <label>
      备注
      <textarea v-model="sample.note" name="notes" rows="3" placeholder="填写样品情况或检测要求"></textarea>
    </label>
    <footer>
      <p>内容仅保留在本页内存中，不会保存到服务器。</p>
      <button type="button" :disabled="!dirty" @click="clearSample">清空</button>
    </footer>
  </form>
</template>

<style scoped>
.lab-sample {
  --ink: var(--hub-ink, #171923);
  --paper: var(--hub-paper, #fff);
  --muted: var(--hub-muted, #595d6b);
  --accent: var(--hub-accent, var(--color-primary, #002fa7));
  --line: color-mix(in srgb, var(--muted) 30%, var(--hub-border, #e5e5e7));
  display: grid;
  align-content: start;
  gap: 18px;
  container-type: inline-size;
  box-sizing: border-box;
  padding: clamp(14px, 3.5%, 24px);
  overflow: auto;
  background: var(--paper);
  color: var(--ink);
  font: 14px/1.5 -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;
}
header, footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
h2, p { margin: 0; }
h2 { font-size: 18px; font-weight: 600; }
.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr));
  gap: 16px;
}
label { display: grid; gap: 7px; min-width: 0; font-weight: 500; }
input, textarea, button {
  box-sizing: border-box;
  min-height: 40px;
  padding: 8px 12px;
  background: var(--paper);
  color: var(--ink);
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
  font-weight: 400;
}
input, textarea { width: 100%; min-width: 0; caret-color: var(--accent); }
textarea { min-height: 92px; resize: vertical; }
input::placeholder, textarea::placeholder, p { color: var(--muted); opacity: 1; }
p { font-size: 13px; }
button { cursor: pointer; flex-shrink: 0; font-weight: 500; }
button.example { color: var(--accent); background: transparent; border-color: transparent; padding-inline: 4px; }
button:hover:enabled { color: var(--accent); border-color: var(--accent); }
button.example:hover { border-color: transparent; text-decoration: underline; text-underline-offset: 4px; }
button:disabled { opacity: .5; cursor: default; }
input:focus, textarea:focus, button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@container (max-width: 440px) {
  input, button { min-height: 44px; }
  input, textarea { font-size: 16px; }
}
</style>
