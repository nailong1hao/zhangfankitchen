# 掌饭小厨（Zhangfan Kitchen）

面向年轻下厨人群的轻量级移动端烹饪陪伴应用（HCI 课程项目工程），基于 **React + TypeScript + Vite + Tailwind CSS + Capacitor** 构建，支持 Web 在线体验与原生 Android APK 打包。

- **在线体验（Netlify）**：https://zhangfan-kitchen.netlify.app
- **Android 包名**：`com.zhangfan.kitchen`

---

## 核心特性

### 1. 双维视觉外观系统（3 种界面风格 × 4 套低饱和冷暖色盘）
支持在 **首次进入引导**、**首页右上角快捷外观浮层** 以及 **「我的 → 侧边栏 → 个性化设置」** 实时无缝切换并本地持久化：
- **3 种高级界面风格**：
  - **杂志编辑风（Editorial）**：`4px` 微圆角、`1px` 细线边框、衬线大标题与等宽数字
  - **器物轻奢风（Architectural）**：`8px` 利落圆角、高对比表面层次与现代工业质感
  - **瑞士直角风（Swiss Grid）**：`0–1px` 锐利直角、`1.5px` 网格线与强反差硬阴影
- **4 套冷暖色盘**：
  - **暖色系**：陶土赤褐、暖沙亚麻、奶油蜜黄
  - **冷色系**：深海岩蓝

### 2. 四大核心使用场景
- **首次进入 4 步个性化引导**：实时外观定制 → 厨艺阶段与下厨场景 → 辣度/咸淡/饮食目标/忌口/默认人数 → 生成专属厨房。
- **首页发现与健身一日食谱**：今日心情匹配食谱 ↔ 健身食谱（减脂 / 增肌塑形 / 维持）一键切换；一日食谱含热量与营养明细、单餐 `⇄` 换菜与整日重生成；涵盖美食挑战、创意饮品/甜品/菜肴与时令「吃点啥 / 去哪吃」。
- **冰箱管理、趣味烹饪小游戏与分步学习**：「我的冰箱｜食材库」支持临期预警、保质期铅笔编辑与仿真录入；烹饪小游戏支持竖屏/横屏自适应切换、调料用量挡位提示与锅具切换；食谱学习支持按人数动态换算瓷勺用量、新手风险提醒、免触屏语音跟做与打卡解锁勋章。
- **社区、右侧边栏抽屉与双模小厨助手**：鼓励不攀比瀑布流社区、市集购物车/订单与 `+` 发布；「我的」右上角 `≡` 抽屉集成 7+3 全量入口；小厨助手内置离线智能引擎（感知冰箱食材与口味忌口），并支持在设置中配置 OpenAI 兼容 API Key 切换真 AI 对话。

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
