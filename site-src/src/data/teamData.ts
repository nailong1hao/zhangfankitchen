export interface TeamMember {
  id: string;
  name: string;
  role: string;
  avatar: string;
  bio?: string;
  contributions?: string[];
}

export const TEAM_MEMBERS: TeamMember[] = [
  {
    id: "member-1",
    name: "张瑞奕",
    role: "项目经理\\产品经理",
    avatar: "./images/avatar_1.png",
    bio: "统筹掌饭小厨整体研发节奏与功能规划，梳理用户痛点与核心业务逻辑，确保各阶段里程碑交付质量。",
    contributions: [
      "负责项目需求分析与产品定位定义",
      "统筹8个阶段报告的时间节点与任务分工",
      "推动高保真原型需求落地与可用性评审"
    ]
  },
  {
    id: "member-2",
    name: "孙合蕊",
    role: "文档撰写与评估",
    avatar: "./images/avatar_2.png",
    bio: "专注于情境调查、任务分析及各阶段学术报告的专业撰写，设计用户测试方案与启发式评估矩阵。",
    contributions: [
      "主导12位真实目标用户的半结构化访谈与记录整理",
      "撰写全部8个阶段的中英文完整项目报告与PPT汇报文档",
      "制定SUS可用性量表测试流程与数据分析总结"
    ]
  },
  {
    id: "member-3",
    name: "李双园",
    role: "AI前后端开发",
    avatar: "./images/avatar_3.png",
    bio: "负责前端交互架构搭建、大语言模型AI烹饪助手接口设计，以及食材识别与智能推荐算法的逻辑实现。",
    contributions: [
      "基于 React + Vite 构建高性能轻量化响应式网站架构",
      "实现AI烹饪问答逻辑与食材智能保质期推断算法",
      "开发视频播放、PDF在线预览及多模态图片灯箱组件"
    ]
  },
  {
    id: "member-4",
    name: "罗美凤",
    role: "UI\\UX设计师",
    avatar: "./images/avatar_4.png",
    bio: "制定「掌饭小厨」视觉规范与温暖治愈系插画美学，完成全套五个页面Photoshop视觉设计及高保真原型界面设计。",
    contributions: [
      "完成五个核心展示页面的Photoshop视觉设计稿输出",
      "绘制专属厨娘IP形象、核心功能手绘图标与品牌色彩体系",
      "输出移动端高保真交互线框与演示海报排版"
    ]
  }
];
