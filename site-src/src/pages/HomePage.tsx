import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { PageId } from "../components/Header";

interface HomePageProps {
  onNavigate: (page: PageId) => void;
}

interface FeatureDetail {
  id: string;
  title: string;
  subtitle: string;
  iconImg: string;
  bgColor: string;
  description: string;
  bullets: string[];
}

const FEATURES: FeatureDetail[] = [
  {
    id: "pantry",
    title: "食材管理",
    subtitle: "Pantry & Fridge Tracking",
    iconImg: "./images/feature_card_1.png",
    bgColor: "#faeedd",
    description: "全方位智能管理冰箱与橱柜食材。支持拍照识别录入、保质期倒计时提醒与分类分温区存放，从源头杜绝食物过期浪费。",
    bullets: [
      "红黄绿临期警报，优先推荐先食食材",
      "冷藏、冷冻、常温多温区分区可视化",
      "食材余量智能估算，无缝生成补货清单"
    ]
  },
  {
    id: "recipe",
    title: "食谱发现",
    subtitle: "Smart Recipe Recommendation",
    iconImg: "./images/feature_card_2.png",
    bgColor: "#e3ede3",
    description: "打破‘先看菜谱再去买菜’的束缚，根据你家冰箱现存食材组合，毫秒级推荐美味可行的家常好菜，解决‘今天吃什么’世纪难题。",
    bullets: [
      "现有食材一键拼盘，精准反向匹配菜品",
      "支持低脂、少盐、素食、快手等多维度筛选",
      "详细步骤拆解与主厨贴士，小白轻松上手"
    ]
  },
  {
    id: "ai",
    title: "AI助手",
    subtitle: "Intelligent Cooking Assistant",
    iconImg: "./images/feature_card_3.png",
    bgColor: "#fae8dc",
    description: "大模型驱动的24小时掌上私人主厨。烹饪突发状况解答、食材相克避坑、调料精准替换建议，全程免触语音交互随叫随到。",
    bullets: [
      "‘炒菜咸了怎么办’、‘焯水要多久’即问即答",
      "支持语音对话，下厨油污不碰手机屏",
      "根据身体状态定制个性化饮食调理建议"
    ]
  },
  {
    id: "community",
    title: "美食社区",
    subtitle: "Food Lovers Community",
    iconImg: "./images/feature_card_4.png",
    bgColor: "#e6eee7",
    description: "温暖真实的美食生活交流圈。晒出每日三餐、记录烹饪心得、打卡私房食谱，与千千万万热爱厨房与生活的小厨伙伴同行。",
    bullets: [
      "精美双列瀑布流日常做饭打卡与摆盘分享",
      "一键复刻达人美味食谱，材料直达库存",
      "同城厨友心得交流与时令风味时节榜单"
    ]
  }
];

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeFeature, setActiveFeature] = useState<FeatureDetail | null>(null);

  useEffect(() => {
    if (!activeFeature) return;
    const prevOverflow = document.body.style.overflow;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveFeature(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [activeFeature]);

  return (
    <div className="w-full bg-white flex flex-col items-center">
      {/* Hero Section matching exact Photoshop design 《网页首页设计1》 */}
      <section className="w-full bg-[#DEE4D6] relative overflow-hidden md:overflow-visible min-h-[580px] lg:h-[600px] flex items-center">
        <div className="max-w-[1440px] w-full mx-auto px-6 sm:px-10 lg:px-16 h-full relative flex flex-col md:flex-row items-center justify-between">
          
          {/* Left Text Block & Doodles */}
          <div className="w-full md:w-[50%] lg:w-[48%] z-20 pt-10 sm:pt-14 md:pt-0 pb-8 md:pb-0 flex flex-col justify-center">
            {/* Title 1: 掌饭小厨 */}
            <h2 className="text-[#54655B] text-3xl sm:text-4xl lg:text-[44px] font-medium tracking-normal leading-tight mb-2 sm:mb-3 lg:mb-4">
              掌饭小厨
            </h2>

            {/* Title 2: 掌上有妙厨  三餐皆好味 */}
            <h1 className="text-[#EB8238] text-2xl sm:text-3xl lg:text-[38px] font-bold tracking-tight leading-tight mb-3 sm:mb-4 lg:mb-5">
              掌上有妙厨  三餐皆好味
            </h1>

            {/* Description Text */}
            <div className="text-[#54655B] text-xs sm:text-sm lg:text-[15px] font-normal leading-[1.8] max-w-xl mb-4 sm:mb-6">
              <p>掌饭小厨是一款集食材管理、菜谱推荐与 AI 烹饪指导于一体的美食</p>
              <p>生活 APP</p>
            </div>

            {/* Hand-drawn Speech Bubbles & Kitchen Doodles matching exact Photoshop design */}
            <div className="w-full max-w-[540px] select-none pointer-events-none transition-transform duration-300">
              <img
                src="./images/hero_bubbles.png"
                alt="今天做什么菜？上掌饭小厨看看！"
                className="w-full h-auto object-contain drop-shadow-sm"
              />
            </div>
          </div>

          {/* Right Kitchen Illustration & Mascot Character */}
          <div className="w-full md:w-[50%] lg:w-[52%] relative md:absolute md:right-0 md:bottom-[-10px] flex justify-center md:justify-end items-end pointer-events-none select-none z-10">
            <img
              src="./images/hero_kitchen_mascot.png"
              alt="掌饭小厨温馨厨房与卡通厨娘形象"
              className="h-[360px] sm:h-[460px] md:h-[540px] lg:h-[614px] w-auto object-contain object-bottom transition-transform duration-300"
            />
          </div>
        </div>
      </section>

      {/* Core Features Section matching exact Photoshop design */}
      <section className="w-full py-12 sm:py-16 lg:pt-[70px] lg:pb-[95px] max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-16 bg-white">
        {/* Section Title: 核心功能 */}
        <div className="text-center mb-10 sm:mb-14 lg:mb-16">
          <h2 className="text-[#54655B] text-2xl sm:text-3xl lg:text-[38px] font-medium tracking-wide">
            核心功能
          </h2>
        </div>

        {/* 4 Feature Cards Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-10 lg:gap-12 justify-items-center max-w-[1200px] mx-auto">
          {FEATURES.map((feat) => (
            <div
              key={feat.id}
              onClick={() => setActiveFeature(feat)}
              className="flex flex-col items-center group cursor-pointer w-full max-w-[180px]"
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  setActiveFeature(feat);
                }
              }}
            >
              {/* Feature Card Box with exact Photoshop border and icon */}
              <div className="w-[124px] h-[118px] sm:w-[136px] sm:h-[130px] lg:w-[148px] lg:h-[141px] rounded-sm flex items-center justify-center transition-all duration-200 group-hover:scale-105 group-hover:shadow-md select-none overflow-hidden">
                <img
                  src={feat.iconImg}
                  alt={feat.title}
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Feature Title below: 食材管理 / 食谱发现 / AI助手 / 美食社区 */}
              <h3 className="mt-3 sm:mt-4 lg:mt-5 text-[#54655B] text-lg sm:text-xl lg:text-[23px] font-normal tracking-wide text-center group-hover:text-[#24352b] transition-colors">
                {feat.title}
              </h3>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Detail Modal on Card Click */}
      {activeFeature && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-150"
          onClick={() => setActiveFeature(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-2xl relative border border-stone-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-4 mb-5">
              <div className="w-16 h-16 rounded-lg overflow-hidden flex items-center justify-center shrink-0 border border-[#b8c95c]">
                <img
                  src={activeFeature.iconImg}
                  alt={activeFeature.title}
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h4 className="text-xl font-bold text-[#2d3a33]">
                  {activeFeature.title}
                </h4>
                <p className="text-xs text-stone-400 font-medium">
                  {activeFeature.subtitle}
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-base text-stone-600 leading-relaxed mb-5">
              {activeFeature.description}
            </p>

            <div className="space-y-2 mb-6 bg-stone-50 p-4 rounded-xl">
              <span className="text-xs font-semibold text-[#647B6E] uppercase tracking-wider block mb-2">
                设计要点与特色：
              </span>
              {activeFeature.bullets.map((b, i) => (
                <div key={i} className="flex items-start gap-2 text-xs sm:text-sm text-stone-700">
                  <CheckCircle2 size={16} className="text-[#647B6E] shrink-0 mt-0.5" />
                  <span>{b}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-100">
              <button
                onClick={() => setActiveFeature(null)}
                className="px-4 py-2 text-stone-500 hover:text-stone-800 text-sm font-medium rounded-lg"
              >
                关闭
              </button>
              <button
                onClick={() => {
                  setActiveFeature(null);
                  onNavigate("prototype");
                }}
                className="px-4 py-2 bg-[#647B6E] hover:bg-[#52665b] text-white text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors"
              >
                <span>在软件原型中查看</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
