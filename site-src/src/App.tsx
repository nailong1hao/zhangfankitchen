import React, { useState, useEffect } from "react";
import { Header, PageId } from "./components/Header";
import { Footer } from "./components/Footer";
import { HomePage } from "./pages/HomePage";
import { ReportsPage } from "./pages/ReportsPage";
import { PrototypePage } from "./pages/PrototypePage";
import { VideoPosterPage } from "./pages/VideoPosterPage";
import { AboutUsPage } from "./pages/AboutUsPage";

export default function App() {
  // Sync page state with window.location.hash for direct navigation support
  const getInitialPage = (): PageId => {
    const hash = window.location.hash.replace("#", "");
    if (["home", "reports", "prototype", "video_poster", "about"].includes(hash)) {
      return hash as PageId;
    }
    return "home";
  };

  const [currentPage, setCurrentPage] = useState<PageId>(getInitialPage);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace("#", "");
      if (!hash) {
        setCurrentPage("home");
      } else if (["home", "reports", "prototype", "video_poster", "about"].includes(hash)) {
        setCurrentPage(hash as PageId);
      }
    };

    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const handleNavigate = (page: PageId) => {
    setCurrentPage(page);
    window.location.hash = page;
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-stone-800 selection:bg-[#DDE5D9] selection:text-[#24352b]">
      {/* Top Navigation Bar */}
      <Header currentPage={currentPage} onNavigate={handleNavigate} />

      {/* Main Page View */}
      <main className="flex-1 flex flex-col">
        {currentPage === "home" && <HomePage onNavigate={handleNavigate} />}
        {currentPage === "reports" && <ReportsPage />}
        {currentPage === "prototype" && <PrototypePage />}
        {currentPage === "video_poster" && <VideoPosterPage />}
        {currentPage === "about" && <AboutUsPage />}
      </main>

      {/* Site Footer */}
      <Footer onNavigate={handleNavigate} />
    </div>
  );
}
