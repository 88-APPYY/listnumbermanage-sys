<template>
  <div class="card">
    <h2>序列号查询</h2>
    <div class="row" style="margin-bottom:12px;">
      <input v-model.trim="code" placeholder="请输入序列号" @keyup.enter="onCheck" />
      <button @click="onCheck">查询</button>
    </div>
    <div v-if="loading">查询中...</div>
    <div v-else-if="result">
      <p>存在：<strong>{{ result.exists ? '是' : '否' }}</strong></p>
      <template v-if="result.exists">
        <p>有效：<strong>{{ result.valid ? '是' : '否' }}</strong></p>
        <p>状态：{{ result.status }}（{{ result.statusText }}）</p>
        <p>激活时间：{{ result.activation_time ?? '-' }}</p>
        <p>备注：{{ result.remark ?? '-' }}</p>
        <p>创建时间：{{ result.create_time }}</p>
        <p>更新时间：{{ result.update_time }}</p>
      </template>
    </div>
  </div>
  </template>

<script setup>
import { ref } from 'vue';
import { api } from '../api/client';

const code = ref('');
const result = ref(null);
const loading = ref(false);

async function onCheck() {
  if (!code.value) return;
  loading.value = true;
  try {
    const { data } = await api.get(`/api/serial/check`, { params: { code: code.value } });
    result.value = data.data;
  } catch (e) {
    result.value = null;
    alert('查询失败：' + (e?.response?.data?.error?.message || e.message));
  } finally {
    loading.value = false;
  }
}
</script>


