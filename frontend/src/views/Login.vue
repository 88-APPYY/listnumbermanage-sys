<template>
  <div class="card">
    <h2>管理员登录</h2>
    <div class="row" style="margin-bottom:8px;">
      <input v-model.trim="username" placeholder="用户名" />
    </div>
    <div class="row" style="margin-bottom:12px;">
      <input v-model.trim="password" type="password" placeholder="密码" />
    </div>
    <button @click="onLogin" :disabled="loading">{{ loading ? '登录中...' : '登录' }}</button>
  </div>
  </template>

<script setup>
import { ref } from 'vue';
import { api, setToken } from '../api/client';
import { useRouter } from 'vue-router';

const router = useRouter();
const username = ref('admin');
const password = ref('admin123');
const loading = ref(false);

async function onLogin() {
  if (!username.value || !password.value) return;
  loading.value = true;
  try {
    const { data } = await api.post('/api/auth/login', { username: username.value, password: password.value });
    setToken(data?.data?.token || '');
    alert('登录成功');
    router.push('/admin');
  } catch (e) {
    alert('登录失败：' + (e?.response?.data?.error?.message || e.message));
  } finally {
    loading.value = false;
  }
}
</script>


