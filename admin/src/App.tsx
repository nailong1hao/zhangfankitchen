import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChefHat,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  RefreshCw,
  ShieldCheck,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  AdminApiError,
  adminApi,
  getAdminToken,
  setAdminToken,
  setAdminUnauthorizedHandler,
} from './api';
import { AnnouncementsTab } from './pages/AnnouncementsTab';
import { ChallengesTab } from './pages/ChallengesTab';
import { GovernanceTab } from './pages/GovernanceTab';
import { LoginPage } from './pages/LoginPage';
import { ModerationTab } from './pages/ModerationTab';
import { OverviewTab, type AdminNavKey } from './pages/OverviewTab';
import type { AdminUser, OverviewResponse } from './types';

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

const NAV_ITEMS: Array<{
  id: AdminNavKey;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: '运营总览', desc: '全局指标、待审队列与运行态', icon: LayoutDashboard },
  { id: 'moderation', label: '社区审查', desc: 'Haiku 5.5 自动审核与人工复核', icon: ShieldCheck },
  { id: 'challenges', label: '大赛推送', desc: '发布官方大赛并群发站内通知', icon: Trophy },
  { id: 'governance', label: '用户与内容', desc: '账号状态管理与创意时令治理', icon: Users },
  { id: 'announcements', label: '公告与日志', desc: '全站系统通知与操作审计记录', icon: Megaphone },
];

export const App: React.FC = () => {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(() => Boolean(getAdminToken()));
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminNavKey>('overview');
  const [moderationFilter, setModerationFilter] = useState<string>('pending');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const adminRef = useRef<AdminUser | null>(null);
  adminRef.current = admin;
  const overviewReqIdRef = useRef(0);

  const notify = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ id, message, tone });
    window.setTimeout(() => {
      setToast((cur) => (cur?.id === id ? null : cur));
    }, 3600);
  }, []);

  const handleLogout = useCallback(() => {
    setAdminToken('');
    setAdmin(null);
    setOverview(null);
    setAuthError(null);
    setActiveTab('overview');
    setRefreshTick(0);
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    setAdminUnauthorizedHandler(() => {
      const wasLoggedIn = Boolean(adminRef.current);
      handleLogout();
      if (wasLoggedIn) {
        notify('管理员登录状态已过期，请重新登录', 'error');
      }
    });
    return () => {
      setAdminUnauthorizedHandler(null);
    };
  }, [handleLogout, notify]);

  const loadOverview = useCallback(async (silent = false) => {
    const reqId = ++overviewReqIdRef.current;
    if (!silent) setOverviewLoading(true);
    try {
      const data = await adminApi.overview();
      if (reqId !== overviewReqIdRef.current) return;
      setOverview(data);
    } catch (err) {
      if (reqId !== overviewReqIdRef.current) return;
      if (err instanceof AdminApiError && err.status === 401) {
        return;
      }
      if (!silent) {
        notify(err instanceof Error ? err.message : '刷新概览数据失败', 'error');
      }
    } finally {
      if (!silent && reqId === overviewReqIdRef.current) {
        setOverviewLoading(false);
      }
    }
  }, [notify]);

  const verifySession = useCallback(async () => {
    if (!getAdminToken()) {
      setAuthError(null);
      setCheckingAuth(false);
      return;
    }
    setCheckingAuth(true);
    setAuthError(null);
    try {
      const res = await adminApi.me();
      setAdmin(res.admin);
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) {
        setAdminToken('');
        setAdmin(null);
        setAuthError(null);
      } else {
        setAuthError(err instanceof Error ? err.message : '无法连接管理后台服务，请稍后重试');
      }
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    void verifySession();
  }, [verifySession]);

  useEffect(() => {
    if (admin) {
      void loadOverview();
    }
  }, [admin, loadOverview]);

  useEffect(() => {
    if (!admin) return;
    let lastAt = 0;
    const triggerSync = (force = false) => {
      if (!force && document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastAt < 400) return;
      lastAt = now;
      void loadOverview(true);
      setRefreshTick((n) => n + 1);
    };
    const onFocus = () => triggerSync(true);
    const onVisibility = () => triggerSync(false);
    const timer = window.setInterval(() => triggerSync(false), 8000);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [admin, loadOverview]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#F7F8F4] flex items-center justify-center text-sm text-[#5E6E64]">
        正在验证管理员会话…
      </div>
    );
  }

  if (!admin && authError) {
    return (
      <div className="min-h-screen bg-[#F7F8F4] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4D9] shadow-sm p-6 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-[#FFFBEB] border border-[#F59E0B]/40 text-[#B45309] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-bold text-[#233329]">暂时无法验证管理员会话</h2>
            <p className="text-xs text-[#617066] leading-relaxed">{authError}</p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void verifySession()}
              className="px-4 py-2 rounded-xl bg-[#4E6E58] hover:bg-[#3F5C48] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>重试连接</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 rounded-xl border border-[#D4DDD1] hover:bg-[#F3F6F1] text-[#34453B] text-xs font-medium"
            >
              重新登录
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!admin) {
    return (
      <LoginPage
        onLoggedIn={(u) => {
          setAdmin(u);
          notify(`欢迎回来，${u.username}`, 'success');
        }}
      />
    );
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];
  const pendingTotal =
    (overview?.stats.pendingPosts ?? 0) + (overview?.stats.pendingComments ?? 0);

  const handleJump = (tab: AdminNavKey, subFilter?: string) => {
    if (tab === 'moderation' && subFilter) {
      setModerationFilter(subFilter);
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#233329] text-[#F1F5EF]">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#344A3D] flex items-center justify-center border border-white/10">
            <ChefHat className="w-5 h-5 text-[#EC834A]" />
          </span>
          <div>
            <div className="text-sm font-bold tracking-wide">掌饭小厨</div>
            <div className="text-[11px] text-[#A8B9AE]">运营管理后台</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#B8C7BC] hover:bg-white/10"
          aria-label="关闭侧边栏"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleJump(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors ${
                active
                  ? 'bg-[#4E6E58] text-white font-semibold'
                  : 'text-[#C6D4CA] hover:bg-white/8 hover:text-white'
              }`}
            >
              <span className="inline-flex items-center gap-2.5 text-sm">
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.id === 'moderation' && pendingTotal > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#D97338] text-white text-[11px] font-bold tabular-nums">
                  {pendingTotal}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 space-y-3 text-xs">
        <a
          href="../"
          target="_blank"
          rel="noreferrer"
          className="w-full px-3 py-2 rounded-lg bg-white/8 hover:bg-white/14 text-[#DCE7D8] inline-flex items-center justify-between transition-colors"
        >
          <span>打开主应用</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>

        <div className="flex items-center justify-between px-1 pt-1">
          <div className="min-w-0">
            <div className="font-semibold text-white truncate">{admin.username}</div>
            <div className="text-[11px] text-[#9FB0A5]">超级管理员</div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="p-2 rounded-lg text-[#C6D4CA] hover:bg-white/10 hover:text-white"
            title="退出登录"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8F4] flex">
      {/* 桌面端固定左侧导航 */}
      <aside className="hidden lg:block w-60 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* 移动端抽屉导航 */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* 右侧主工作区 */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#F7F8F4]/95 backdrop-blur-sm border-b border-[#DCE4D9] px-5 sm:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#D4DDD1] bg-white text-[#233329]"
              aria-label="打开导航菜单"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-[#233329] truncate">{currentNav.label}</h1>
              <p className="text-xs text-[#64746A] truncate">{currentNav.desc}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${
                overview && !overview.system.aiConfigured
                  ? 'bg-[#FFFBEB] border-[#F59E0B]/40 text-[#92400E]'
                  : 'bg-white border-[#C8DBC9] text-[#2F5B3E]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>
                {overview && !overview.system.aiConfigured
                  ? 'AI 审查：未配置（规则兜底）'
                  : `AI 审查：${overview?.system.aiModerationModel || 'claude-haiku-5-5'}`}
              </span>
            </span>

            <button
              type="button"
              onClick={() => {
                void loadOverview();
                setRefreshTick((n) => n + 1);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-white hover:bg-[#F3F6F1] text-xs font-medium text-[#34453B] inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
              <span>同步</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 sm:px-8 py-6 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewTab data={overview} loading={overviewLoading} onJump={handleJump} />
          )}
          {activeTab === 'moderation' && (
            <ModerationTab
              initialFilter={moderationFilter}
              refreshTick={refreshTick}
              onNotify={notify}
              onStatsChanged={() => void loadOverview()}
            />
          )}
          {activeTab === 'challenges' && (
            <ChallengesTab
              refreshTick={refreshTick}
              onNotify={notify}
              onStatsChanged={() => void loadOverview()}
            />
          )}
          {activeTab === 'governance' && (
            <GovernanceTab
              refreshTick={refreshTick}
              onNotify={notify}
              onStatsChanged={() => void loadOverview()}
            />
          )}
          {activeTab === 'announcements' && (
            <AnnouncementsTab
              refreshTick={refreshTick}
              onNotify={notify}
              onStatsChanged={() => void loadOverview()}
            />
          )}
        </main>
      </div>

      {/* 全局操作反馈条 */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-sm px-4 py-3 rounded-xl shadow-lg border text-xs font-medium ${
            toast.tone === 'error'
              ? 'bg-[#FEF2F2] border-[#F5C2C0] text-[#991B1B]'
              : toast.tone === 'success'
                ? 'bg-[#233329] border-[#233329] text-white'
                : 'bg-white border-[#DCE4D9] text-[#233329]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};
