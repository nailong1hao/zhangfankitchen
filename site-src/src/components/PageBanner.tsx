import React from "react";

interface PageBannerProps {
  title: string;
  subtitle?: string;
}

export const PageBanner: React.FC<PageBannerProps> = ({ title, subtitle }) => {
  return (
    <section className="w-full bg-[#DDE5D9] flex flex-col items-center justify-center py-10 sm:py-14 md:py-16 px-4 select-none">
      <h1 className="text-3xl sm:text-4xl md:text-[50px] font-bold text-white tracking-[0.06em] uppercase text-center drop-shadow-sm font-sans">
        {title}
      </h1>
      {subtitle && (
        <p className="mt-2.5 sm:mt-3 text-sm sm:text-base md:text-[17px] text-white font-normal text-center tracking-wide opacity-95">
          {subtitle}
        </p>
      )}
    </section>
  );
};
