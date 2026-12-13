# 掌饭小厨（Zhangfan Kitchen）

面向年轻下厨人群的轻量级移动端烹饪陪伴应用（HCI 课程项目工程），基于 **React + TypeScript + Vite + Tailwind CSS + MediaPipe Hand Landmarker + Capacitor** 构建，支持 Web 在线体验与原生 Android APK 打包。

- **在线体验（Cloudflare Pages）**：https://zhangfankitchen.pages.dev
- **Android 包名**：`com.zhangfan.kitchen`

---

## 核心特性

### 1. 双维视觉外观系统（4 种界面风格 × 6 套现代及低饱和冷暖色盘）
支持在 **首次进入引导**、**首页右上角快捷外观浮层** 以及 **「我的 → 侧边栏 → 个性化设置」** 实时无缝切换并本地持久化：
- **4 种高级界面风格**：
  - **现代柔光玻璃（Modern Glass，默认）**：大圆角磨砂玻璃容器、微光氛围顶栏、悬浮胶囊底部导航与亮/暗双色深度适配
  - **杂志编辑风（Editorial）**：`4px` 微圆角、`1px` 细线边框、衬线大标题与等宽数字
  - **器物轻奢风（Architectural）**：`8px` 利落圆角、高对比表面层次与现代工业质感
  - **瑞士直角风（Swiss Grid）**：`0–1px` 锐利直角、`1.5px` 网格线与强反差硬阴影
- **6 套色盘**：
  - **现代玻璃系**：晴空柔光（亮色默认）、深空玻璃（暗黑模式）
  - **暖色系**：陶土赤褐、暖沙亚麻、奶油蜜黄
  - **冷色系**：深海岩蓝

### 2. 5 固定菜单 + 标签化个性化架构
- **底部 5 个固定主菜单**：`食材 / 食谱 / 首页 / 社区 / 我的`，菜单结构恒定稳定，不随人群画像变动。
- **首页标签化个性化与独立运营位**：
  - **今日心情自由输入 + 聊天式智能推荐**：支持自由输入一句话描述当下心情或想吃的口味，并支持自定义增删心情词标签，结合城市、冰箱已有食材与个人口味生成聊天式推荐与食谱卡。
  - **可自定义场景/人群过滤标签流**：健身减脂、宝妈辅食、新手快手、创意灵感、时令推荐、清淡低脂等全部降级为可点选、可二次点击取消、可自由增删的过滤标签，并轻量衔接健身一日食谱、创意工坊与时令指南专题页。
  - **独立平台运营活动 Banner**：秋日厨神挑战赛等时效性运营活动独立呈现并标注活动周期，与常驻功能解耦。

### 3. 252+ 食材大全与单手语音极简录入
- **概念清晰分层**：明确区分 **「我的食材（我的冰箱）」**（家里现有）、**「食材大全」**（252+ 种真实常见食材图鉴，支持自定义新增食材）与 **「菜篮子」**（当前做菜选配，一键跳转匹配菜谱/实验厨房）。
- **单手拇指热区 + 语音优先极简录入**：
  - 高频录入入口下沉至屏幕底部单手拇指热区，默认优先 **语音快速录入**（优先调用 Web Speech API，未授权/无麦克风时提供仿真语音交互），扫码/拍照作为备选。
  - 输入或说出食材名后由系统自动归类、匹配图标与默认保质期；提供常用直观单位快捷点选与**可拖动保质期滑动条**；弱化繁琐余量数字维护；保留点击食材弹出半屏菜谱筛选的快看快退体验。

### 4. 直观计量图示与免触屏自动计时跟做
- **直观计量可视化**：食谱用料清单支持按用餐人数动态换算，并集成 **瓷勺、手掌、拳头、茶杯、捏撮、片/根、碗** 等直观生活参照图示，告别克数换算焦虑。
- **免触屏分步烹饪跟做**：移除繁琐的新手/进阶开关与油手手动勾选完成按钮，始终呈现关键安全提醒，支持步骤随进度自动完成、语音播报朗读与自动倒计时，以及打卡解锁大厨成长勋章。

### 5. 核心创新：MediaPipe Hand Landmarker 隔空手势控制屏幕与横屏跟做视频
- **本地离线 MediaPipe 视觉识别**：集成 `@mediapipe/tasks-vision` 与本地 WASM / `hand_landmarker.task` 模型（GPU 优先、自动降级 CPU），具备 21 个手部关键点实时骨架预览、静态姿态防抖蓄力与触发冷却机制。
- **全局隔空手势控屏**：在首页顶栏一键开启全局隔空手势，支持上下挥手顺滑滚屏、向左挥手切换底部主菜单、向右挥手返回上一页、握拳确认当前焦点主项。
- **横屏全屏跟做视频 + 隔空操控**：食谱学习页内置横屏/竖屏自适应视频舞台，支持 **GitHub 开源菜谱双模教学视频（本地轻量实拍 MP4 + B 站教学 BV 号外嵌/跳转双模切换）** 与**导入本地 MP4 烹饪视频**，全程支持隔空手势控制播放/暂停、切换上/下一步、调节音量、快进 10 秒与启动语音计时；在无摄像头或弱光环境下自动提供一键模拟手势兜底面板，确保全场景零门槛体验。

### 6. 端侧真 SQLite 关系数据库（sql.js WASM + IndexedDB）
- **标准 SQLite 关系模型（`src/db/schema.sql`）**：通过 `sql.js` WebAssembly 引擎在浏览器与 Android WebView 端侧运行真实 SQLite 数据库，包含 `app_meta`、`user_profile`、`ingredients`（252+ 食材）、`fridge_items`、`recipes`、`recipe_ingredients`、`recipe_steps`、`recipe_videos`（菜谱教学视频目录）、`mood_tags`、`home_filter_tags`、`check_ins`、`community_posts`、`challenges`、`creatives`、`seasonal_dishes`、`restaurants`、`orders`、`drafts`、`favorites_likes`、`chat_messages`、`kv_store` 等关系表。
- **IndexedDB 二进制持久落盘与平滑迁移**：`src/db/sqliteEngine.ts` 自动将完整 `.sqlite` 二进制持久化至 IndexedDB（`zhangfan_sqlite_idb`）；首次启动自动检测并平滑迁移旧版 `zhangfan_v1_*` `localStorage` 数据；支持在「我的 → 设置 → AI 接口与系统 → SQLite 端侧关系数据库」实时查看各表 `SELECT COUNT(*)` 统计，以及一键 **导出 `.sqlite` 文件**、**导入恢复** 与 **重置种子库**。

### 7. 社区、侧边栏抽屉与双模小厨助手
- 鼓励不攀比双列瀑布流社区、市集购物车/订单与 `+` 发布；
- 「我的」右上角 `≡` 抽屉集成全量扩展入口与个人橱窗；
- 小厨 AI 助手内置离线智能引擎（感知冰箱食材与口味忌口），并支持在设置中配置 OpenAI 兼容 API Key 切换真 AI 对话。

### 8. 在线壳热更新与离线加速缓存
- **Capacitor 在线壳模式**：Android APK 直接加载线上 Netlify 地址，Web 端推送发版后手机端无需重新安装 APK 即可自动同步新界面与功能，断网时优雅展示本地兜底页 `offline.html`。
- **Service Worker 分层缓存**：页面导航与 `version.json` 采用 **Network First** 保证第一时间获取新版本；`/mediapipe/*`（7.46MB 手势模型与 WASM）、`/sqlite/*`（sql.js WASM）、`/videos/*`（示范做菜视频）与带哈希的 `/assets/*` 采用 **Cache First** 持久缓存到本地，二次打开秒开且省流量。
- **手动检查更新**：支持在「我的 → 设置 → AI 接口与系统 → 版本与在线热更新」随时查看当前 `buildId`、检测线上最新版并一键清理页面缓存无缝刷新。

---

## 本地开发与构建

### 环境要求
- Node.js >= 20
- 构建 Android APK 需要 JDK 17 与 Android SDK（API 34）

### Web 开发与预览
```bash
npm install
npm run dev       # 启动本地开发服务器
npm run build     # TypeScript 检查 + 生产构建（输出至 dist/）
npm run preview   # 本地预览生产构建
```

### Android APK 打包（Capacitor）
```bash
npm run build
npx cap sync android
cd android
# 首次构建前在 android/local.properties 中配置本机 sdk.dir
./gradlew assembleDebug
# 产物位于 android/app/build/outputs/apk/debug/app-debug.apk
```

### Netlify 部署
仓库根目录已包含 `netlify.toml`（配置 `npm run build`、`dist` 发布目录与 SPA 路由回退），可直接连接 GitHub 仓库或通过 `netlify deploy --prod --dir=dist` 发布。
