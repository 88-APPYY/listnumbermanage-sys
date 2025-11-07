## 项目简介

基于 Node.js + Express + MySQL 的序列号管理后端：
- 公共接口用于校验序列号真实性与激活信息
- 管理员端提供登录、序列号增删改查、激活

## 运行环境
- Node.js 18+
- MySQL 8+/5.7（已存在数据库 `manage`，表 `admin`、`serial_number`）

## 快速开始
1) 安装依赖
```bash
npm install
```

2) 配置环境变量（在项目根目录新建文件 `.env`）
```
PORT=3000

# 数据库配置（已按你的环境默认值设置，可不填）
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=123456
DB_NAME=manage

# JWT 配置
JWT_SECRET=please_change_me
JWT_EXPIRES_IN=12h

# 管理员初始化（可选：用于运行一次性初始化脚本）
ADMIN_INIT_USERNAME=admin
ADMIN_INIT_PASSWORD=admin123
```

3) 初始化管理员（可选，若数据库中还没有管理员）
```bash
npm run init-admin
```

4) 启动服务
```bash
npm run start
```

健康检查：`GET /health`

## 前端（Vue 3 + Vite）

### 安装与启动
```bash
cd frontend
npm install
# 可选：在 .env 文件中设置 VITE_API_BASE（不设置则走 Vite 代理到 http://localhost:3000）
echo VITE_API_BASE=http://localhost:3000 > .env
npm run dev
```
开发地址默认：`http://localhost:5173`

### 页面说明
- `/` 用户查询页：输入序列号调用 `/api/serial/check`
- `/login` 管理员登录：成功后保存 token 到浏览器 localStorage
- `/admin` 管理页：列表/分页/筛选、创建、编辑、删除、激活

## API 文档

### 认证
- POST `/api/auth/login`
  - 请求体：`{ username, password }`
  - 响应：`{ success: true, data: { token } }`

请求需携带 `Authorization: Bearer <token>` 访问受保护接口。

### 序列号（公共）
- GET `/api/serial/check?code=xxxx`
  - 响应：
  ```json
  {
    "success": true,
    "data": {
      "exists": true,
      "valid": true,
      "status": 2,
      "statusText": "已激活",
      "activation_time": "2025-11-03T02:20:00.000Z",
      "remark": "批次A",
      "create_time": "...",
      "update_time": "..."
    }
  }
  ```

### 序列号（管理员）
- GET `/api/serial`（分页/筛选）
  - 参数：`page`、`pageSize`、`status`(0/1/2)、`keyword`（按序列号模糊）
  - 响应示例：`{ success: true, data: [ ... ], meta: { page, pageSize, total } }`

- POST `/api/serial`（新增/批量）
  - 请求体：`{ items: [{ serial_code, status=1, remark }] }`
  - 冲突：若存在重复 `serial_code` 返回 409

- PUT `/api/serial/:id`（更新）
  - 可更新：`serial_code`、`status`、`remark`、`activation_time`（可传 null 取消激活）

- DELETE `/api/serial/:id`（删除）

- POST `/api/serial/:id/activate`（激活）
  - 仅当 `status != 0` 时会成功，设置 `status=2` 且 `activation_time=NOW()`

## 注意
- 确保你已按题述 SQL 创建了 `admin`、`serial_number` 表
- 生产环境请修改 `JWT_SECRET` 并限制暴露端口

## 用 Postman 测试指南

### 0) 前置条件
- 已启动服务：`http://localhost:3000`
- 数据库连通，表结构已创建

### 1) 创建环境与变量
1. 打开 Postman → Environments → New → 命名为 `SerialManage Local`。
2. 新增变量：
   - `baseUrl` = `http://localhost:3000`
   - `token` = 留空（登录后自动写入）
3. 选中右上角环境下拉，切换为 `SerialManage Local`。

### 2) 新建集合并配置授权
1. 新建 Collection，命名 `SerialManage API`。
2. 在集合的 Auth 选项卡：
   - Type 选择 `Bearer Token`
   - Token 填写 `{{token}}`
3. 保存。这样集合下的受保护接口自动带上 `Authorization: Bearer {{token}}`。

### 3) 登录获取 JWT（写入 token 变量）
- 请求：`POST {{base_url}}/api/auth/login`
- Body → raw → JSON：
```
{
  "username": "admin",
  "password": "admin123"
}
```
- Tests 脚本（在该请求的 Tests 里粘贴）：
```javascript
const json = pm.response.json();
if (json && json.success && json.data && json.data.token) {
  pm.environment.set('token', json.data.token);
}
```
- 发送请求，预期 200，`success=true`，并自动把 `token` 写入环境。

### 4) 公共接口：校验序列号
- 请求：`GET {{baseUrl}}/api/serial/check?code=ABC123`
- 预期：200，`success=true`，返回 `exists/valid/status/...`。

### 5) 管理端：分页查询序列号
- 请求：`GET {{baseUrl}}/api/serial?page=1&pageSize=10&status=1&keyword=ABC`
- 预期：200，`data` 为数组，`meta` 包含 `page/pageSize/total`。

### 6) 管理端：批量新增序列号
- 请求：`POST {{baseUrl}}/api/serial`
- Body → raw → JSON：
```
{
  "items": [
    { "serial_code": "ABC123", "status": 1, "remark": "批次A" },
    { "serial_code": "XYZ999", "status": 1, "remark": "批次A" }
  ]
}
```
- 预期：201，返回 created 数量；若有重复，HTTP 409。

### 7) 管理端：更新序列号
- 请求：`PUT {{baseUrl}}/api/serial/{{id}}`
- Body 示例（任选字段）：
```
{
  "serial_code": "ABC123-UPDATED",
  "status": 2,
  "remark": "调整备注",
  "activation_time": null
}
```
- 预期：200，`updated=true`；若重复序列号冲突，HTTP 409。

### 8) 管理端：删除序列号
- 请求：`DELETE {{baseUrl}}/api/serial/{{id}}`
- 预期：200，`deleted=true`；不存在时 404。

### 9) 管理端：激活序列号
- 请求：`POST {{baseUrl}}/api/serial/{{id}}/activate`
- 预期：200，`activated=true`；当记录不存在或 `status=0` 时 400。

### 10) 常见问题（Postman）
- 若 401，请确认已先调用登录并将 `token` 成功写入环境。
- 若 404，请检查 URL 是否以 `/api/...` 开头。
- 若 500，请查看响应中的 `error.message` 与服务端控制台日志。


