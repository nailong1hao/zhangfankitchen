# 掌饭小厨：Cloudflare Pages + Render 免费部署指南

本方案将前后端分离部署，均使用免费套餐且无需绑卡：
- **前端（Cloudflare Pages）**：托管静态页面、MediaPipe 模型与示范视频，**不限流量/带宽**，单文件上限 25 MB（本项目最大单文件 14.24 MB，完全满足）。
- **后端（Render Free Web Service）**：运行 Express + `sql.js`（SQLite）API 服务。免费实例在 15 分钟无访问后会自动休眠（首次唤醒需约 30~50 秒），实例重启后本地 SQLite 数据库会恢复为初始种子数据。

---

## 第一步：推送最新代码到 GitHub

确认以下新增文件已提交并推送到 GitHub 仓库的 `main` 分支：
- `render.yaml`
- `frontend/public/_headers`
- `frontend/.env.example`

```bash
git add render.yaml frontend/public/_headers frontend/.env.example DEPLOY_CLOUDFLARE_RENDER.md
git commit -m "chore: add Cloudflare Pages and Render deployment config"
git push origin main
```

---

## 第二步：在 Render 部署后端 API

### 方式 A：Blueprint 一键导入（推荐）

1. 打开 [https://dashboard.render.com](https://dashboard.render.com) 并用 GitHub 账号登录。
2. 点击右上角 **New +** → **Blueprint**。
3. 选择本仓库 `zhangfankitchen`，Render 会自动识别根目录下的 `render.yaml`。
4. 确认服务名（如 `zhangfan-kitchen-api`）后点击 **Apply**，等待构建和启动完成（首次约 2~3 分钟）。
5. （可选）如果需要启用服务端默认 AI 助手，进入该服务的 **Environment** 页面，手动添加环境变量 `AI_API_KEY`（或 `AI_API_KEY_ENC` 与 `AI_KEY_SECRET`），点击 **Save Changes** 触发重新部署。

### 方式 B：手动创建 Web Service（备选）

如果不想用 Blueprint，也可以点击 **New +** → **Web Service** 手动填写：
- **Root Directory**：`backend`
- **Runtime**：`Node`
- **Build Command**：`npm install --include=dev && npm run build`
- **Start Command**：`npm start`
- **Instance Type**：`Free`
- **Health Check Path**：`/api/health`
- **Environment Variables**：
  - `NODE_VERSION` = `22`
  - `NODE_ENV` = `production`
  - `JWT_SECRET` = 任意 32 位以上随机字符串（必填）
  - `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` / `AI_PROTOCOL`（按需）

### 验证后端是否上线

部署成功后，Render 顶部会给出一个类似 `https://zhangfan-kitchen-api.onrender.com` 的域名。在浏览器打开：

```text
https://<你的Render域名>/api/health
```

看到类似如下 JSON 即表示后端部署成功：

```json
{"ok":true,"engine":"sqlite-wasm","aiConfigured":false,"aiModel":"claude-haiku-5-5"}
```

---

## 第三步：在 Cloudflare Pages 部署前端

1. 打开 [https://dash.cloudflare.com](https://dash.cloudflare.com) 登录账号。
2. 左侧菜单进入 **Workers & Pages** → 点击 **Create** → 切换到 **Pages** 标签 → 点击 **Connect to Git**。
3. 授权并选择 GitHub 仓库 `zhangfankitchen`，点击 **Begin setup**。
4. 按下表填写构建配置：

| 配置项 | 填写内容 |
| --- | --- |
| **Production branch** | `main` |
| **Framework preset** | `None`（或 `Vite`） |
| **Root directory**（点击 Path/高级展开） | `frontend` |
| **Build command** | `npm run build` |
| **Build output directory** | `dist` |

5. 展开 **Environment variables (advanced)**，添加以下变量（Production 与 Preview 建议都配）：

| 变量名 | 值 |
| --- | --- |
| `NODE_VERSION` | `22` |
| `VITE_API_BASE_URL` | `https://<你的Render域名>`（**末尾不要带 `/`**） |

6. 点击 **Save and Deploy**，等待构建完成（约 1~2 分钟）。
7. 构建完成后，Cloudflare 会分配 `https://<项目名>.pages.dev` 域名（也可在 **Custom domains** 绑定自己的域名）。

---

## 第四步：上线验收清单

打开新的 `*.pages.dev` 网站，依次确认：
1. 首页与静态资源正常加载，开发者工具 Network 中 `/assets/*`、`/mediapipe/*`、`/videos/*` 返回 200。
2. 点击「一键体验演示账号」或注册/登录，请求发往 `https://<你的Render域名>/api/...` 且无 CORS 报错。
3. 如果后端刚从休眠中唤醒，首次登录可能等待约 30~50 秒，唤醒后后续操作秒开。

---

## 实用贴士

### 1. 演示/答辩前避免 Render 休眠
如果要在课堂或评审现场演示，可以提前 2 分钟访问一次 `https://<你的Render域名>/api/health` 唤醒服务；也可以用免费监控服务（如 UptimeRobot 或 cron-job.org）每隔 10~14 分钟定时请求一次 `/api/health`。

### 2. 后续同步更新 Android APK（`capacitor.config.ts`）
新域名验收通过后，若仍需打包 Android APK：
1. 修改 `capacitor.config.ts` 中 `server.url` 为新的 `https://<项目名>.pages.dev`；
2. 将 `server.allowNavigation` 更新为对应的新域名和 `*.pages.dev`；
3. 重新执行 Capacitor 同步并打包 APK。
