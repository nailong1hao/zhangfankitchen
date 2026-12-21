import React from "react";
import { PageId } from "./Header";

interface FooterProps {
  onNavigate: (page: PageId) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="w-full bg-[#f8faf8] border-t border-[#e2ebe0] py-12 mt-auto">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-12 md:px-16 lg:px-24 flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Brand Lockup */}
        <div className="flex flex-col items-center md:items-start text-center md:text-left">
          <div className="flex items-center gap-2 mb-1.5">
            <img
              src="./images/logo.png"
              alt="掌饭小厨"
              className="h-8 w-auto object-contain"
            />
          </div>
          <p className="text-xs text-[#708478]">
            掌上有妙厨，三餐皆好味 · 智能美食生活平台人机交互课程项目
          </p>
        </div>

        {/* Quick Links */}
        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-[#55695e]">
          <button
            onClick={() => {
              onNavigate("home");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-[#27382f] transition-colors"
          >
            首页
          </button>
          <span>·</span>
          <button
            onClick={() => {
              onNavigate("reports");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-[#27382f] transition-colors"
          >
            阶段报告
          </button>
          <span>·</span>
          <button
            onClick={() => {
              onNavigate("prototype");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-[#27382f] transition-colors"
          >
            软件原型
          </button>
          <span>·</span>
          <button
            onClick={() => {
              onNavigate("video_poster");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-[#27382f] transition-colors"
          >
            视频/海报
          </button>
          <span>·</span>
          <button
            onClick={() => {
              onNavigate("about");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="hover:text-[#27382f] transition-colors"
          >
            关于我们
          </button>
        </div>

        {/* Copyright */}
        <div className="text-xs text-[#8c9e94] text-center md:text-right">
          <p>© 2026 掌饭小厨人机交互课程项目研发小组. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};
