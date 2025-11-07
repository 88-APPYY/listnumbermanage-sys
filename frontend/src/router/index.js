import { createRouter, createWebHashHistory } from 'vue-router';
import Check from '../views/Check.vue';
import Login from '../views/Login.vue';
import Admin from '../views/Admin.vue';

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'check', component: Check },
    { path: '/login', name: 'login', component: Login },
    { path: '/admin', name: 'admin', component: Admin }
  ]
});

export default router;


