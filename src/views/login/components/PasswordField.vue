<script setup lang="ts">
  import { ref } from 'vue';

  defineProps<{
    id: string;
    label: string;
    placeholder: string;
    disabled: boolean;
    autocomplete: 'current-password' | 'new-password';
    hint?: string;
  }>();
  const password = defineModel<string>({ required: true });
  const visible = ref(false);
</script>

<template>
  <div class="field-group">
    <div class="field-label">
      <label :for="id">{{ label }}</label>
      <slot />
    </div>
    <div class="field-input-wrap">
      <svg
        viewBox="0 0 24 24"
        class="field-icon"
        aria-hidden="true"
      >
        <rect
          x="4"
          y="10"
          width="16"
          height="12"
          rx="2"
        />
        <path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2" />
      </svg>
      <input
        :id="id"
        v-model="password"
        :type="visible ? 'text' : 'password'"
        :placeholder="placeholder"
        :disabled="disabled"
        :autocomplete="autocomplete"
        :aria-describedby="hint ? id + '-hint' : undefined"
        autocapitalize="off"
        :spellcheck="false"
      />
      <button
        type="button"
        class="visibility-toggle"
        :aria-label="(visible ? '隐藏' : '显示') + label"
        :aria-controls="id"
        :disabled="disabled"
        @click="visible = !visible"
      >
        <svg
          viewBox="0 0 24 24"
          class="field-icon"
          aria-hidden="true"
        >
          <path
            v-if="visible"
            d="m3 3 18 18m-11-11a3 3 0 0 0 4 4m-9-8a18 18 0 0 0-3 6s4 7 10 7c1.7 0 3.2-.5 4.6-1.2M10 5.2c.7-.1 1.3-.2 2-.2 6 0 10 7 10 7s-.7 1.4-2.2 3.1"
          />
          <g v-else>
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
            <circle
              cx="12"
              cy="12"
              r="3"
            />
          </g>
        </svg>
      </button>
    </div>
    <p
      v-if="hint"
      :id="id + '-hint'"
      class="field-hint"
    >
      {{ hint }}
    </p>
  </div>
</template>
