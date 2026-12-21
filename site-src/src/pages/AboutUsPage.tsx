import React from "react";
import { PageBanner } from "../components/PageBanner";
import { TEAM_MEMBERS } from "../data/teamData";

export const AboutUsPage: React.FC = () => {
  return (
    <div className="w-full bg-white flex flex-col items-center min-h-[calc(100vh-120px)]">
      {/* Banner strictly matching Image 5 */}
      <PageBanner title="ABOUT US" />

      <main className="w-full max-w-[1440px] mx-auto px-6 sm:px-12 md:px-16 lg:px-24 py-12 sm:py-16 md:py-20">
        {/* Section Heading strictly matching Image 5 */}
        <div className="mb-12 sm:mb-16 md:mb-20">
          <h2 className="text-2xl sm:text-3xl md:text-[32px] font-bold text-[#111111] tracking-tight">
            团队介绍
          </h2>
        </div>

        {/* 4 Team Members Grid strictly matching Image 5 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 sm:gap-12 lg:gap-8 justify-items-center">
          {TEAM_MEMBERS.map((member) => (
            <div
              key={member.id}
              className="flex flex-col items-center text-center w-full max-w-[280px]"
            >
              {/* Circular Photo strictly matching Image 5: true circle contour with distinct border, slight scale on hover */}
              <div className="w-44 h-44 sm:w-48 sm:h-48 md:w-52 md:h-52 lg:w-56 lg:h-56 aspect-square shrink-0 rounded-full overflow-hidden border-[3.5px] border-[#c8d6c7] shadow-[0_4px_16px_rgba(0,0,0,0.06)] transition-all duration-300 hover:scale-105 hover:border-[#647B6E] hover:shadow-md select-none bg-stone-100 flex items-center justify-center">
                <img
                  src={member.avatar}
                  alt={member.name}
                  className="w-full h-full aspect-square object-cover object-center rounded-full select-none block"
                />
              </div>

              {/* Name strictly matching Image 5 */}
              <h3 className="mt-6 sm:mt-7 text-lg sm:text-xl md:text-[21px] font-medium text-[#222222] tracking-wide">
                {member.name}
              </h3>

              {/* Role strictly matching Image 5 */}
              <p className="mt-1.5 sm:mt-2 text-sm sm:text-[15px] text-[#555555] font-normal tracking-wide">
                {member.role}
              </p>
            </div>
          ))}
        </div>

        {/* Course Team Vision & Project Background Note */}
        <section className="mt-20 sm:mt-28 p-8 sm:p-10 rounded-2xl bg-stone-50 border border-stone-200/80 max-w-4xl mx-auto text-center space-y-4">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#647B6E] bg-[#DDE5D9]/50 px-3 py-1 rounded-full">
            关于「掌饭小厨」人机交互课程项目
          </span>
          <h3 className="text-xl sm:text-2xl font-bold text-[#222222]">
            让每一位下厨者，都能感受人间烟火的温柔与从容
          </h3>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed max-w-2xl mx-auto">
            我们是一支由不同专业背景同学组成的跨学科团队，因共同的创意与热情走到一起，致力于打造面向做饭新手的食谱 APP「掌饭小厨」，帮助大家轻松解决“今天吃什么”的难题，让烹饪变得简单又有趣。
          </p>
        </section>
      </main>
    </div>
  );
};
