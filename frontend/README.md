# 掌饭小厨 · 前端工程（`zhangfan-app/frontend`）

本目录为掌饭小厨（Zhangfan Kitchen）的前端源码，基于 **React 18 + TypeScript + Vite + Tailwind CSS + MediaPipe Hand Landmarker** 构建，采用统一的奶油鼠尾草视觉语言（`#FAFAF6` / `#91A982`），所有业务数据通过 Express + SQLite 后端接口持久化。

> 完整全栈架构、同源 HTTPS 部署、`/site/` 展示站挂载与 Android APK 双重自动更新发版流程请参见上级根目录文档：[../README.md](../README.md)。

---

## 核心功能模块

1. **情绪首页与个性化推荐**：顶部 5 种手绘心情表情联动食谱推荐、三合一自动轮播（美食大赛 / 城市时令 / 创意厨房）、自由心情标签与过滤标签。
2. **家庭冰箱与食材管理**：6 大食材分类（含独立「水果」分类）、临期食材预警、悬浮菜篮子与全量可做食谱匹配、语音/手动快捷录入。
3. **食谱学习与 MediaPipe 隔空手势**：全站调料「小勺/大勺 + 克数/毫升」双标注、1–8 人份动态换算、本地离线 MediaPipe 21 关键点隔空手势控屏与横竖屏跟做视频舞台。
4. **每日挑战、创意厨房与社区私信**：极简两栏打卡与个人心情打卡日历、三分类创意厨房、瀑布流社区与后端 SQLite 持久化一对一私信。
5. **AI 小厨陪伴助手**：可拖拽/贴边/双击变身的悬浮小厨，支持结合冰箱余料与心情的对话荐菜。
6. **双重自动更新**：支持 Web 端 `version.json` + Service Worker 热更新，以及 Capacitor Android 壳内原生 APK 自动检测、进度下载、SHA-256 校验与覆盖安装。

---

## 本地开发与构建

```bash
npm install
npm run dev        # 启动本地开发服务器（默认 5173，/api 代理到 http://127.0.0.1:3001）
npm run typecheck  # TypeScript 类型检查
npm run build      # 同步 MediaPipe WASM + 生成 version.json + 生产构建（输出至 dist/）
npm run preview    # 本地预览生产构建
```

### 环境变量

默认同源部署（由 `backend` 托管 `frontend/dist`）无需设置额外环境变量；若独立静态部署，可参考 `.env.example` 配置 `VITE_API_BASE_URL`。

### Android 同步与打包

Capacitor 配置（`capacitor.config.ts`）、`@capacitor/*` 依赖与 `android/` 工程均位于上级根目录 `zhangfan-app/`，请在上级目录执行：

```bash
npm run cap:sync
npm run apk:release
```
