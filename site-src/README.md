# 掌饭小厨 · 课程成果展示网站

掌饭小厨（Zhangfan Kitchen）人机交互课程成果展示站，基于 **React 19 + TypeScript + Vite + Tailwind CSS + PDF.js** 构建，使用相对资源路径（`base: './'`）与 Hash 路由，支持同源部署至 `/site/` 子路径。

## 目录结构

```text
site-src/
├── index.html              # 单页入口
├── vite.config.ts          # Vite 构建配置（base: './'）
├── public/
│   ├── images/             # 页面视觉与头像素材
│   ├── posters/            # 长幅展示海报
│   ├── reports/            # 7 个阶段课程报告（PDF / PPTX / XLSX）
│   ├── videos/             # 概念与低保真原型演示视频
│   ├── cmaps/              # PDF.js 中文字体映射表
│   ├── standard_fonts/     # PDF.js 标准字体资源
│   └── pdf.worker.min.mjs  # PDF.js Worker 脚本
└── src/
    ├── components/         # 页头、页脚、灯箱、PDF 预览与视频弹窗
    ├── data/               # 阶段报告、原型模块与团队成员数据
    └── pages/              # 首页、阶段报告、软件原型、视频/海报、关于我们
```

## 本地开发与构建

```bash
npm install
npm run dev        # 启动开发服务器（端口 3000）
npm run typecheck  # TypeScript 类型检查
npm run build      # 构建静态产物至 dist/
```

构建生成的 `dist/` 目录可直接同步至后端 `SHOWCASE_SITE_DIR` 对应目录以挂载至 `/site/`。
