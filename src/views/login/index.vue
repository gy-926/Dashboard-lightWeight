<script setup lang="ts">
  import { computed, ref } from 'vue';
  import AuthShell from './components/AuthShell.vue';
  import PasswordField from './components/PasswordField.vue';
  import { useLoginForm } from './useLoginForm';
  import { NEW_PASSWORD_HINT } from '@/utils/password-policy';

  const { form, isLoading, errorMsg, isSignUp, resetHelpVisible, handleLogin, toggleMode } =
    useLoginForm();
  const demo = { ...form };
  const usingDemo = computed(
    () => form.username === demo.username && form.password === demo.password
  );
  const passwordKey = ref(0);

  function fillDemo() {
    Object.assign(form, demo);
    passwordKey.value++;
    resetHelpVisible.value = false;
    errorMsg.value = '';
  }

  function switchMode() {
    if (isLoading.value) return;
    toggleMode();
    // 注册时不沿用演示凭据或已填写的登录密码。
    Object.assign(form, isSignUp.value ? { username: '', password: '' } : demo);
    passwordKey.value++;
  }
</script>

<template>
  <AuthShell
    class="auth-entry"
    :title="isSignUp ? '创建账号' : '安全登录'"
  >
    <p
      v-if="isSignUp"
      class="auth-note"
    >
      使用邮箱注册工作台账号。
    </p>
    <p
      v-else-if="usingDemo"
      class="auth-note"
    >
      已填入公开演示账号，可直接登录体验。
    </p>
    <p
      v-else
      class="auth-note"
    >
      使用自己的账号登录，或
      <button
        type="button"
        class="auth-link"
        :disabled="isLoading"
        @click="fillDemo"
      >
        填入演示账号
      </button>
    </p>

    <form
      class="login-form"
      :aria-busy="isLoading"
      @submit.prevent="handleLogin"
    >
      <div class="field-group">
        <label
          for="username"
          class="field-label"
          >邮箱地址</label
        >
        <div class="field-input-wrap">
          <svg
            viewBox="0 0 24 24"
            class="field-icon"
            aria-hidden="true"
          >
            <rect
              x="2"
              y="4"
              width="20"
              height="16"
              rx="3"
            />
            <path d="m3 6 9 7 9-7" />
          </svg>
          <input
            id="username"
            v-model="form.username"
            type="email"
            placeholder="请输入邮箱"
            :disabled="isLoading"
            autocomplete="email"
            autocapitalize="off"
            :spellcheck="false"
          />
        </div>
      </div>

      <PasswordField
        :key="passwordKey"
        id="password"
        v-model="form.password"
        label="密码"
        :placeholder="isSignUp ? '至少 8 位，含字母、数字和符号' : '请输入密码'"
        :disabled="isLoading"
        :autocomplete="isSignUp ? 'new-password' : 'current-password'"
        :hint="isSignUp ? NEW_PASSWORD_HINT : undefined"
      >
        <button
          v-if="!isSignUp"
          type="button"
          class="auth-link forgot-password-link"
          :aria-expanded="resetHelpVisible"
          :disabled="isLoading"
          @click="resetHelpVisible = !resetHelpVisible"
        >
          忘记密码？
        </button>
      </PasswordField>

      <p
        v-if="resetHelpVisible"
        role="status"
        class="field-hint"
      >
        请联系管理员重置密码，当前未提供邮件重置服务。
      </p>
      <p
        v-if="errorMsg"
        role="alert"
        class="error-alert"
      >
        {{ isSignUp && errorMsg === NEW_PASSWORD_HINT ? '请按上述要求设置密码。' : errorMsg }}
      </p>

      <button
        type="submit"
        class="login-btn"
        :disabled="isLoading"
      >
        <template v-if="isLoading">
          <span
            class="spinner-ring"
            aria-hidden="true"
          ></span>
          {{ isSignUp ? '注册中…' : '登录中…' }}
        </template>
        <template v-else>
          {{ isSignUp ? '注册' : '登录工作台' }}
          <svg
            viewBox="0 0 24 24"
            class="field-icon"
            aria-hidden="true"
          >
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
        </template>
      </button>

      <div class="toggle-mode">
        <button
          type="button"
          :disabled="isLoading"
          @click="switchMode"
        >
          {{ isSignUp ? '已有账号？' : '没有账号？'
          }}<span class="auth-link">{{ isSignUp ? '去登录' : '去注册' }}</span>
        </button>
      </div>
    </form>
  </AuthShell>
</template>
