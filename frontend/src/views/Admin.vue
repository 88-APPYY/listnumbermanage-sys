<template>
  <div class="card">
    <div class="row" style="justify-content: space-between;">
      <h2>序列号管理</h2>
      <div>
        <button @click="logout">退出登录</button>
      </div>
    </div>

    <div class="row" style="margin:12px 0; flex-wrap: wrap;">
      <input v-model.trim="keyword" placeholder="按序列号模糊查询" />
      <select v-model.number="status">
        <option :value="undefined">全部状态</option>
        <option :value="1">有效</option>
        <option :value="2">已激活</option>
        <option :value="0">无效</option>
      </select>
      <button @click="fetchList">搜索</button>
      <button @click="openCreate">新增</button>
    </div>

    <table>
      <thead>
        <tr>
          <th>ID</th>
          <th>序列号</th>
          <th>状态</th>
          <th>激活时间</th>
          <th>备注</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="item in list" :key="item.id">
          <td>{{ item.id }}</td>
          <td>{{ item.serial_code }}</td>
          <td>{{ item.status }}</td>
          <td>{{ item.activation_time ?? '-' }}</td>
          <td>{{ item.remark ?? '-' }}</td>
          <td class="actions">
            <button @click="openEdit(item)">编辑</button>
            <button @click="onActivate(item)" :disabled="item.status===2">激活</button>
            <button @click="onDelete(item)">删除</button>
          </td>
        </tr>
        <tr v-if="!loading && list.length===0">
          <td colspan="6">暂无数据</td>
        </tr>
      </tbody>
    </table>

    <div class="row" style="margin-top:12px;">
      <button :disabled="page===1" @click="page--; fetchList()">上一页</button>
      <div>第 {{ page }} 页 / 共 {{ totalPages }} 页（共 {{ total }} 条）</div>
      <button :disabled="page>=totalPages" @click="page++; fetchList()">下一页</button>
    </div>

    <div class="card" v-if="showForm" style="margin-top:16px;">
      <h3>{{ form.id ? '编辑序列号' : '新增序列号' }}</h3>
      <div class="row" style="margin-bottom:8px;">
        <input v-model.trim="form.serial_code" placeholder="序列号" />
        <select v-model.number="form.status">
          <option :value="1">有效</option>
          <option :value="2">已激活</option>
          <option :value="0">无效</option>
        </select>
      </div>
      <div class="row" style="margin-bottom:12px;">
        <input v-model.trim="form.remark" placeholder="备注（可选）" />
      </div>
      <div class="row">
        <button @click="onSubmit">保存</button>
        <button @click="closeForm">取消</button>
      </div>
    </div>
  </div>
  </template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { api, setToken } from '../api/client';
import { useRouter } from 'vue-router';

const router = useRouter();
const loading = ref(false);
const list = ref([]);
const page = ref(1);
const pageSize = ref(10);
const total = ref(0);
const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize.value)));
const keyword = ref('');
const status = ref();

const showForm = ref(false);
const form = ref({ id: null, serial_code: '', status: 1, remark: '' });

function openCreate() {
  form.value = { id: null, serial_code: '', status: 1, remark: '' };
  showForm.value = true;
}
function openEdit(item) {
  form.value = { id: item.id, serial_code: item.serial_code, status: item.status, remark: item.remark || '' };
  showForm.value = true;
}
function closeForm() { showForm.value = false; }

async function fetchList() {
  loading.value = true;
  try {
    const { data } = await api.get('/api/serial', { params: { page: page.value, pageSize: pageSize.value, keyword: keyword.value || undefined, status: status.value } });
    list.value = data.data || [];
    total.value = data.meta?.total || 0;
  } catch (e) {
    if (e?.response?.status === 401) {
      alert('请先登录');
      router.push('/login');
    } else {
      alert('加载失败：' + (e?.response?.data?.error?.message || e.message));
    }
  } finally {
    loading.value = false;
  }
}

async function onSubmit() {
  try {
    if (!form.value.serial_code) return alert('请填写序列号');
    if (form.value.id) {
      await api.put(`/api/serial/${form.value.id}`, { serial_code: form.value.serial_code, status: form.value.status, remark: form.value.remark || null });
    } else {
      await api.post('/api/serial', { items: [{ serial_code: form.value.serial_code, status: form.value.status, remark: form.value.remark || null }] });
    }
    closeForm();
    fetchList();
  } catch (e) {
    alert('保存失败：' + (e?.response?.data?.error?.message || e.message));
  }
}

async function onDelete(item) {
  if (!confirm(`确认删除序列号 ${item.serial_code} 吗？`)) return;
  try {
    await api.delete(`/api/serial/${item.id}`);
    fetchList();
  } catch (e) {
    alert('删除失败：' + (e?.response?.data?.error?.message || e.message));
  }
}

async function onActivate(item) {
  try {
    await api.post(`/api/serial/${item.id}/activate`);
    fetchList();
  } catch (e) {
    alert('激活失败：' + (e?.response?.data?.error?.message || e.message));
  }
}

function logout() {
  setToken('');
  router.push('/login');
}

onMounted(fetchList);
</script>


