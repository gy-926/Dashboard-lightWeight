<script setup lang="ts">
  import AuthShell from './components/AuthShell.vue';
  import PasswordField from './components/PasswordField.vue';
  import { usePasswordChange } from './usePasswordChange';
  import { NEW_PASSWORD_HINT } from '@/utils/password-policy';

  const { form, isLoading, errorMsg, successMsg, handleUpdatePassword } = usePasswordChange();
</script>

<template>
  <AuthShell title="修改密码">
    <p class="auth-note">修改成功后，请用新密码重新登录。</p>
    <form
      class="login-form"
      :aria-busy="isLoading"
      @submit.prevent="handleUpdatePassword"
    >
      <PasswordField
        id="oldPassword"
        v-model="form.oldPassword"
        label="原密码"
        placeholder="请输入原密码"
        :disabled="isLoading || Boolean(successMsg)"
        autocomplete="current-password"
      />
      <PasswordField
        id="password"
        v-model="form.password"
        label="新密码"
        placeholder="至少 8 位，含字母、数字和符号"
        :disabled="isLoading || Boolean(successMsg)"
        autocomplete="new-password"
        :hint="NEW_PASSWORD_HINT"
      />
      <PasswordField
        id="confirmPassword"
        v-model="form.confirmPassword"
        label="确认新密码"
        placeholder="请再次输入新密码"
        :disabled="isLoading || Boolean(successMsg)"
        autocomplete="new-password"
      />
      <p
        v-if="errorMsg"
        role="alert"
        class="error-alert"
      >
        {{ errorMsg === NEW_PASSWORD_HINT ? '请按上述要求设置新密码。' : errorMsg }}
      </p>
      <p
        v-if="successMsg"
        role="status"
        class="success-alert"
      >
        {{ successMsg }}
      </p>
      <button
        type="submit"
        class="login-btn"
        :disabled="isLoading || Boolean(successMsg)"
      >
        <span
          v-if="isLoading"
          class="spinner-ring"
          aria-hidden="true"
        ></span>
        {{ isLoading ? '处理中…' : '确认修改' }}
      </button>
      <div class="toggle-mode">
        <router-link
          to="/login"
          class="auth-link"
          >返回登录</router-link
        >
      </div>
    </form>
  </AuthShell>
</template>
