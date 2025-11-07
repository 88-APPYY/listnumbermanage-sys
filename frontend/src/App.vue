<template>
  <div class="layout">
    <header class="header">
      <nav>
        <a href="#/">用户查询</a>
        <a href="#/admin">管理后台</a>
        <a href="#/login">管理员登录</a>
      </nav>
    </header>
    <main class="main">
      <router-view />
    </main>
  </div>
  </template>

<script setup>
</script>

<style scoped>
.layout { max-width: 960px; margin: 0 auto; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, "PingFang SC", "Microsoft YaHei", sans-serif; }
.header { display: flex; align-items: center; justify-content: space-between; padding: 12px 0; }
nav a { margin-right: 12px; text-decoration: none; color: #1677ff; }
.main { padding: 16px 0; }
</style>


