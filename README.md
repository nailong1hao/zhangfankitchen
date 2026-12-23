# 掌饭小厨（Zhangfan Kitchen）全栈与移动端工程

面向独居青年与下厨新手的情绪陪伴型智能厨房应用（HCI 课程项目），采用 **React 18 + TypeScript + Vite + Tailwind CSS + MediaPipe + Node.js / Express + sql.js（SQLite）+ Capacitor Android** 全栈架构，支持同源 HTTPS 托管、Web 实时热更新与原生 Android APK 自动更新。

- **统一线上服务地址**：`https://202.112.195.68:18080`
- **运营管理后台（同源挂载）**：`https://202.112.195.68:18080/admin/`
- **Assignment 8 成果展示站（同源挂载）**：`https://202.112.195.68:18080/site/`
- **最新 Android 客户端下载**：`https://202.112.195.68:18080/downloads/zhangfan-latest.apk`
- **Android 包名**：`com.zhangfan.kitchen`

---

## 目录结构

```text
zhangfan-app/
├── package.json              # 工作区根脚本与 Capacitor 依赖（dev/build/typecheck/test/cap:sync/apk:release）
├── capacitor.config.ts       # Capacitor 配置（在线壳指向统一 HTTPS 地址 + 严格安全选项）
├── .github/workflows/
│   └── deploy-site.yml       # GitHub Pages 自动构建与部署工作流（针对 site-src/）
├── backend/                  # Express + JWT + sql.js（SQLite）后端、AI 内容审核、同源静态托管与 APK 发布接口
│   ├── .env.example          # 环境变量模板（含 HTTPS TLS、管理员凭据、AI 上游、/admin 与 /site 挂载等）
│   ├── data/                 # SQLite 数据文件落盘目录（不入库）
│   └── releases/             # 原生 APK 自动更新发布目录（android-release.json + zhangfan-latest.apk）
├── frontend/                 # React 18 + Vite + Tailwind + MediaPipe 隔空手势主应用前端
│   ├── .env.example          # 前端可选跨域 API 根地址模板（同源部署留空即可）
│   └── public/               # Service Worker、离线兜底页、MediaPipe 模型与示范视频
├── admin/                    # React 18 + Vite + Tailwind 桌面端运营管理后台（构建后挂载于 /admin/）
├── site-src/                 # React 19 + Vite 课程成果展示站源码（构建后挂载于 /site/ 或 GitHub Pages）
├── tests/                    # 自动化后端 API、管理审核、前端单元测试与三端 Playwright E2E 巡检脚本
└── android/                  # Capacitor Android 原生壳工程（证书 Pinning + ZhangfanUpdater 自动更新插件）
```

---

## 本地开发与构建

### 环境要求

- Node.js >= 22
- 构建 Android APK 需要 JDK 17 与 Android SDK（API 34）

### 安装依赖与启动

```bash
# 根目录、后端、主应用前端、管理后台、成果展示站安装依赖
npm install
npm --prefix backend install
npm --prefix frontend install
npm --prefix admin install
npm --prefix site-src install

# 同时启动后端（3001）与主应用前端（5173，/api 自动代理到后端）
npm run dev

# 单独启动管理后台（5174）或成果展示站（3000）
npm run dev:admin
npm run dev:site

# 类型检查与全量构建（涵盖 backend / frontend / admin，展示站可单独执行）
npm run typecheck
npm run typecheck:site
npm run build
npm run build:site

# 运行自动化测试（后端 API、管理审核与前端单元测试；以及三端 Playwright 端到端巡检）
npm run test
npm run test:e2e
```

---

## 同源 HTTPS、`/admin/` 后台与 `/site/` 展示站托管

后端 Express 服务内置静态托管能力，无需额外 Nginx 即可同源部署主应用前端、管理后台、API、展示站与 APK 下载：

1. 先执行 `npm run build` 生成 `backend/dist`、`frontend/dist` 与 `admin/dist`；如需同源挂载展示站，另执行 `npm run build:site` 生成 `site-src/dist`。
2. 在 `backend/.env` 中配置关键变量（完整说明见 `backend/.env.example`）：
   - **基础与安全**：`NODE_ENV=production`、`PORT=18080`、`JWT_SECRET`、`AI_KEY_SECRET`、`CORS_ORIGINS`、`FRAME_ANCESTORS`（允许外站内嵌原型如 GitHub Pages）、`TRUST_PROXY`（反向代理跳数，直连留空）
   - **HTTPS 证书**：`TLS_CERT_PATH` / `TLS_KEY_PATH`（摄像头与 MediaPipe 隔空手势在非 localhost 环境下要求安全上下文）
   - **AI 助手与内容审查**：`AI_BASE_URL`、`AI_API_KEY_ENC`（或 `AI_API_KEY`）、`AI_MODEL`、`AI_MODERATION_MODEL`（未配置时自动降级为本地规则兜底并转人工复核）
   - **运营管理后台**：`ADMIN_USERNAME`、`ADMIN_PASSWORD`（或 `ADMIN_PASSWORD_ENC`）、`ADMIN_DIST_DIR=../admin/dist`（同源挂载于 `/admin/`）
   - **演示开关**：`ENABLE_DEMO_LOGIN`、`ALLOW_MOCK_UNLOCK`
   - **前端、展示站与 APK 发布**：
     - `FRONTEND_DIST_DIR=../frontend/dist`：主站 SPA 同源托管于 `/`
     - `SHOWCASE_SITE_DIR=../site-src/dist`（或服务器独立部署目录如 `~/zhangfan-app/site`）：成果展示站同源托管于 `/site/`
     - `ANDROID_RELEASES_DIR=./releases`：提供 `GET /api/app/android-release` 与 `GET /downloads/zhangfan-latest.apk`
3. 启动服务：`npm --prefix backend run start`。

---

## Web 热更新 + 原生 APK 双重自动更新发版流程

### 1. 仅更新 Web 页面与后端接口（无需重装 APK）

Android 客户端采用 Capacitor 在线壳模式加载 `https://202.112.195.68:18080`，并配合 `version.json` 与 Service Worker：

1. 在本地或服务器重新构建 `frontend/dist` 与 `backend/dist` 并重启后端。
2. 手机端再次打开 App 或在「我的 → 设置 → 版本与在线热更新」点击检查 Web 更新即可拉取最新界面。

### 2. 更新原生代码、证书或版本（原生 APK 自动覆盖升级）

Android 原生工程已内置：
- **精确服务端证书 Pinning**：`android/app/src/main/res/raw/zhangfan_server_cert.pem` + `network_security_config.xml` + `MainActivity.onReceivedSslError` 逐字节校验 SHA-256 指纹，安全信任自签名校园 HTTPS 服务器而不放开明文或任意证书。
- **原生自动更新插件 `ZhangfanUpdater`**：通过 `GET /api/app/android-release` 比对 `versionCode`，在 App 内使用证书 Pinning 下载 APK、上报实时进度、校验 SHA-256，并通过 `FileProvider` 拉起系统安装器完成覆盖升级。

发版步骤：

1. **升级版本号**：递增 `android/app/build.gradle` 中的 `versionCode`（整数）与 `versionName`。
2. **确保使用固定发布签名（否则系统会因签名不一致拒绝覆盖安装）**：
   - 本地 `android/zhangfan-release.jks` 与 `android/keystore.properties` 已被 `.gitignore` 忽略，请妥善本地备份，严禁提交私钥到仓库。
   - CI 或其他机器可通过环境变量提供：`ZHANGFAN_KEYSTORE_FILE`、`ZHANGFAN_KEYSTORE_PASSWORD`、`ZHANGFAN_KEY_ALIAS`、`ZHANGFAN_KEY_PASSWORD`。
3. **同步并构建 Release APK**：
   ```bash
   npm run build:frontend
   npm run cap:sync
   cd android
   ./gradlew assembleRelease   # Windows 下执行 gradlew.bat assembleRelease
   ```
   签名产物路径：`android/app/build/outputs/apk/release/app-release.apk`。
4. **发布到服务端 `releases/` 目录**：
   - 计算 APK 文件的字节大小（`sizeBytes`）与小写十六进制 `sha256`。
   - 将 APK 上传至服务器 `ANDROID_RELEASES_DIR/zhangfan-latest.apk`。
   - 同步更新 `ANDROID_RELEASES_DIR/android-release.json`（含 `versionCode`、`versionName`、`downloadUrl`、`sha256`、`sizeBytes`、`releaseNotes`、`forceUpdate`、`publishedAt`）。
5. 已安装旧版 APK 的手机打开 App 后将自动收到升级弹窗，点击即可下载校验并覆盖安装。

> 若服务端更换了 TLS 证书，请将新公钥导出覆盖 `android/app/src/main/res/raw/zhangfan_server_cert.pem` 后再发版 APK。
