import React, { useState } from "react";
import { Menu, X } from "lucide-react";

export type PageId = "home" | "reports" | "prototype" | "video_poster" | "about";

interface HeaderProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
}

export const NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: "home", label: "首页" },
  { id: "reports", label: "阶段报告" },
  { id: "prototype", label: "软件原型" },
  { id: "video_poster", label: "视频/海报" },
  { id: "about", label: "关于我们" },
];

export const Header: React.FC<HeaderProps> = ({ currentPage, onNavigate }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (page: PageId) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-stone-100 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
      <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-16 h-20 sm:h-24 lg:h-[110px] flex items-center justify-between">
        {/* Brand Logo matching exact Photoshop design */}
        <button
          onClick={() => handleNavClick("home")}
          className="flex items-center transition-opacity hover:opacity-90 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/30 rounded"
          aria-label="掌饭小厨首页"
        >
          <img
            src="./images/logo.png"
            alt="掌饭小厨"
            className="h-10 sm:h-14 lg:h-[68px] w-auto object-contain select-none"
          />
        </button>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-7 lg:gap-11" aria-label="主要导航">
          {NAV_ITEMS.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNavClick(item.id)}
                className={`text-[17px] lg:text-[21px] tracking-wide font-normal transition-all duration-150 relative py-2 focus:outline-none ${
                  isActive
                    ? "text-[#24352b] font-medium"
                    : "text-[#546358] hover:text-[#24352b]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 w-full h-[2.5px] bg-[#647B6E] rounded-full transition-all" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Mobile Hamburger Button */}
        <div className="flex md:hidden items-center">
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2.5 rounded-lg text-[#55695f] hover:bg-stone-100 focus:outline-none"
            aria-label={mobileMenuOpen ? "关闭菜单" : "打开菜单"}
          >
            {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-white/98 backdrop-blur-md border-b border-stone-200 px-6 py-4 shadow-lg animate-in slide-in-from-top-2 duration-200">
          <div className="flex flex-col space-y-2">
            {NAV_ITEMS.map((item) => {
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center justify-between px-4 py-3 rounded-lg text-base font-medium text-left transition-colors ${
                    isActive
                      ? "bg-[#DDE5D9] text-[#24352b]"
                      : "text-[#55695f] hover:bg-stone-50"
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && (
                    <span className="w-2 h-2 rounded-full bg-[#EB8238]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
