import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bot,
  Check,
  CloudDownload,
  Database,
  Download,
  Flame,
  Hand,
  LogOut,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DISLIKE_OPTIONS, PERSONA_OPTIONS } from '../../data/mockData';
import { SubPageHeader } from '../common/SubPageHeader';
import type { DietGoal, SaltLevel, SpiceLevel } from '../../types';

const SPICE_OPTIONS: SpiceLevel[] = ['不辣', '微辣', '中辣', '特辣', '爆辣'];
const SALT_OPTIONS: SaltLevel[] = ['清淡', '适中', '浓郁'];
const DIET_OPTIONS: DietGoal[] = ['正常均衡', '减脂轻食', '增肌高蛋白', '重口解馋'];

const PRIVACY_PREFS_KEY = 'zhangfan_privacy_notify_prefs_v1';

interface PrivacyNotifyPrefs {
  dmAlerts: boolean;
  expiryAlerts: boolean;
  publicNewPosts: boolean;
  allowDmFromAll: boolean;
}

const DEFAULT_PREFS: PrivacyNotifyPrefs = {
  dmAlerts: true,
  expiryAlerts: true,
  publicNewPosts: true,
  allowDmFromAll: true,
};

function readPrefs(): PrivacyNotifyPrefs {
  try {
    const raw = localStorage.getItem(PRIVACY_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<PrivacyNotifyPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'personalization' | 'system';
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  initialMode = 'personalization',
}) => {
  const {
    authUser,
    logout,
    profile,
    updateProfile,
    resetOnboarding,
    gestureEnabled,
    setGestureEnabled,
    showToast,
    sqliteStatus,
    exportSqliteDatabase,
    refreshSqliteStats,
    resetSqliteDatabase,
  } = useApp();

  const [mode, setMode] = useState<'personalization' | 'system'>(initialMode);
  const [prefs, setPrefs] = useState<PrivacyNotifyPrefs>(() => readPrefs());
  const [confirmResetSqlite, setConfirmResetSqlite] = useState(false);
  const [resettingSqlite, setResettingSqlite] = useState(false);

  // 在线热更新与 Service Worker 状态
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
  const currentBuildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev-local';
  const [swStatus, setSwStatus] = useState<
    'ready' | 'waiting' | 'registering' | 'unregistered' | 'unsupported'
  >('unsupported');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateCheckState, setUpdateCheckState] = useState<
    'idle' | 'latest' | 'available' | 'error'
  >('idle');
  const [remoteVersionInfo, setRemoteVersionInfo] = useState<{
    version: string;
    buildId: string;
    buildTime?: string;
    notes?: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setConfirmResetSqlite(false);
    void refreshSqliteStats();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.waiting) setSwStatus('waiting');
          else if (reg?.active || navigator.serviceWorker.controller) setSwStatus('ready');
          else if (reg?.installing) setSwStatus('registering');
          else setSwStatus('unregistered');
        })
        .catch(() => setSwStatus('unsupported'));
    } else {
      setSwStatus('unsupported');
    }
  }, [open, initialMode, refreshSqliteStats]);

  useEffect(() => {
    const onSwUpdate = () => {
      setSwStatus('waiting');
      setUpdateCheckState('available');
    };
    window.addEventListener('zf-sw-update', onSwUpdate);
    return () => window.removeEventListener('zf-sw-update', onSwUpdate);
  }, []);

  if (!open) return null;

  const updatePref = (key: keyof PrivacyNotifyPrefs) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(PRIVACY_PREFS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const toggleDislike = (item: string) => {
    const exists = profile.dislikes.includes(item);
    updateProfile({
      dislikes: exists
        ? profile.dislikes.filter((d) => d !== item)
        : [...profile.dislikes, item],
    });
  };

  const handleCheckHotUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const resp = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = (await resp.json()) as {
        version?: string;
        buildId?: string;
        buildTime?: string;
        notes?: string;
      };
      const remoteVersion = String(data.version || currentVersion);
      const remoteBuildId = String(data.buildId || '');

      let hasWaitingSw = false;
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update().catch(() => undefined);
          hasWaitingSw = Boolean(reg.waiting);
          if (hasWaitingSw) setSwStatus('waiting');
        }
      }

      const isNewBuild = Boolean(remoteBuildId && remoteBuildId !== currentBuildId);
      const isNewVersion = remoteVersion !== currentVersion;

      setRemoteVersionInfo({
        version: remoteVersion,
        buildId: remoteBuildId || currentBuildId,
        buildTime: data.buildTime,
        notes: data.notes,
      });

      if (isNewBuild || isNewVersion || hasWaitingSw) {
        setUpdateCheckState('available');
        showToast(`发现线上新版本 v${remoteVersion}`, 'success');
      } else {
        setUpdateCheckState('latest');
        showToast('当前已是最新版本', 'info');
      }
    } catch {
      setUpdateCheckState('error');
      showToast('检查更新失败，请确认网络连接后重试', 'warning');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyHotUpdate = async () => {
    if (applyingUpdate) return;
    setApplyingUpdate(true);
    showToast('正在切换至最新线上版本…', 'info');
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        reg?.active?.postMessage({ type: 'CLEAR_PAGES_CACHE' });
        await reg?.update().catch(() => undefined);
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys.filter((k) => k.startsWith('zhangfan-pages')).map((k) => caches.delete(k))
        );
      }
    } catch {
      // ignore
    }
    window.setTimeout(() => {
      window.location.reload();
    }, 180);
  };

  const renderToggleRow = (
    title: string,
    desc: string,
    checked: boolean,
    onToggle: () => void
  ) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-[#42483F]">{title}</div>
        <p className="text-[11px] text-[#8A9185] mt-0.5 leading-relaxed">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
          checked ? 'bg-[#91A982] justify-end' : 'bg-[#DCE2D7] justify-start'
        }`}
      >
        <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={mode === 'personalization' ? '口味与交互偏好' : '系统与账号设置'}
          subtitle="掌饭小厨 · 奶油鼠尾草定制体验"
          onBack={onClose}
        />

        {/* 顶部模式分段切换 */}
        <div className="px-4 pt-3 pb-2 shrink-0 bg-[#FAFAF6]">
          <div className="bg-white rounded-2xl p-1 border border-[#E8EFE3] grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setMode('personalization')}
              className={`py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'personalization'
                  ? 'bg-[#91A982] text-white'
                  : 'text-[#687063] hover:bg-[#FAFAF6]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>口味与偏好</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('system')}
              className={`py-2 rounded-xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mode === 'system'
                  ? 'bg-[#91A982] text-white'
                  : 'text-[#687063] hover:bg-[#FAFAF6]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>手势与系统</span>
            </button>
          </div>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto px-4 pt-2 pb-8 space-y-3.5 no-scrollbar pb-safe">
          {mode === 'personalization' ? (
            <>
              {/* MediaPipe 隔空手势快捷开关 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6E8760] mb-1">
                  <Hand className="w-3.5 h-3.5" />
                  <span>HAND GESTURE · MEDIAPIPE</span>
                </div>
                {renderToggleRow(
                  '隔空手势控屏（MediaPipe）',
                  '做饭手上有油污时，挥手切换页面或上下滚动，握拳确认当前卡片',
                  gestureEnabled,
                  () => {
                    const next = !gestureEnabled;
                    setGestureEnabled(next);
                    showToast(
                      next ? '已开启隔空手势控屏' : '已关闭隔空手势控屏',
                      next ? 'success' : 'info'
                    );
                  }
                )}
              </section>

              {/* 厨艺阶段 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2.5">
                <div>
                  <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                    COOKING STAGE
                  </div>
                  <h4 className="text-[14.5px] font-bold text-[#42483F] mt-0.5">
                    我的厨艺阶段
                  </h4>
                </div>
                <div className="space-y-1.5">
                  {PERSONA_OPTIONS.map((opt) => {
                    const active = profile.persona === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          updateProfile({ persona: opt.id });
                          showToast(`厨艺身份已更新为「${opt.label}」`, 'success');
                        }}
                        className={`w-full flex items-center gap-3 p-2.5 rounded-[14px] text-left cursor-pointer transition-colors border ${
                          active
                            ? 'bg-[#E8EFE3]/85 border-[#91A982]'
                            : 'bg-[#FAFAF6] border-transparent hover:bg-[#E8EFE3]/40'
                        }`}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-bold text-[#42483F]">
                              {opt.label}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white text-[#5B7350] text-[10px] font-semibold border border-[#E8EFE3]">
                              {opt.badge}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8A9185] truncate mt-0.5">
                            {opt.description}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#6E8760] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 口味、目标与人数 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                      TASTE & DIET
                    </div>
                    <h4 className="text-[14.5px] font-bold text-[#42483F] mt-0.5">
                      口味偏好与默认份量
                    </h4>
                  </div>
                  <Flame className="w-4 h-4 text-[#E99A68]" />
                </div>

                {/* 辣度 */}
                <div>
                  <div className="text-[12px] font-semibold text-[#687063] mb-2">辣度偏好</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SPICE_OPTIONS.map((level) => {
                      const active = profile.spiceLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => updateProfile({ spiceLevel: level })}
                          className={`px-3 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 咸淡 */}
                <div>
                  <div className="text-[12px] font-semibold text-[#687063] mb-2">咸淡口味</div>
                  <div className="grid grid-cols-3 gap-2">
                    {SALT_OPTIONS.map((level) => {
                      const active = profile.saltLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => updateProfile({ saltLevel: level })}
                          className={`py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 饮食目标 */}
                <div>
                  <div className="text-[12px] font-semibold text-[#687063] mb-2">饮食目标</div>
                  <div className="grid grid-cols-2 gap-2">
                    {DIET_OPTIONS.map((goal) => {
                      const active = profile.dietGoal === goal;
                      return (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => updateProfile({ dietGoal: goal })}
                          className={`py-1.5 rounded-full text-[12px] font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                          }`}
                        >
                          {goal}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 默认用餐人数 */}
                <div className="flex items-center justify-between pt-3 border-t border-[#E8EFE3]">
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#91A982]" />
                    <span className="text-[12.5px] font-semibold text-[#42483F]">默认做饭人数</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateProfile({ defaultServings: Math.max(1, profile.defaultServings - 1) })
                      }
                      className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[14px] font-bold w-9 text-center text-[#5B7350] zf-num">
                      {profile.defaultServings}人
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateProfile({ defaultServings: Math.min(6, profile.defaultServings + 1) })
                      }
                      className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 忌口 */}
                <div className="pt-3 border-t border-[#E8EFE3]">
                  <div className="text-[12px] font-semibold text-[#687063] mb-2">
                    忌口排除（多选）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DISLIKE_OPTIONS.map((item) => {
                      const active = profile.dislikes.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleDislike(item)}
                          className={`px-2.5 py-1 rounded-full text-[11.5px] font-medium cursor-pointer transition-colors border ${
                            active
                              ? 'bg-[#FCECE8] text-[#D96B52] border-[#D96B52]/40'
                              : 'bg-[#FAFAF6] text-[#687063] border-[#E8EFE3]'
                          }`}
                        >
                          {active ? `× ${item}` : item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 通知与隐私偏好 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] divide-y divide-[#E8EFE3]">
                <div className="pb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6E8760]">
                  <Bell className="w-3.5 h-3.5" />
                  <span>NOTIFICATIONS & PRIVACY</span>
                </div>
                {renderToggleRow(
                  '私信与互动消息提醒',
                  '收到厨友新私信、点赞或暖心评论时优先展示角标提示',
                  prefs.dmAlerts,
                  () => updatePref('dmAlerts')
                )}
                {renderToggleRow(
                  '临期食材保质期提醒',
                  '冰箱食材剩余保质期 ≤ 2 天时优先提醒消耗',
                  prefs.expiryAlerts,
                  () => updatePref('expiryAlerts')
                )}
                {renderToggleRow(
                  '允许厨友向我发起私信',
                  '关闭后仅已互加好友可向你发送 1 对 1 私信',
                  prefs.allowDmFromAll,
                  () => updatePref('allowDmFromAll')
                )}
              </section>

              {/* 重新体验首次引导 */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  resetOnboarding();
                }}
                className="w-full py-2.5 rounded-full bg-white hover:bg-[#E8EFE3]/60 border border-[#E8EFE3] text-[#42483F] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4 text-[#6E8760]" />
                <span>重新体验首次登录引导页</span>
              </button>
            </>
          ) : (
            <>
              {/* MediaPipe 手势控屏 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#6E8760] mb-1">
                  <Hand className="w-3.5 h-3.5" />
                  <span>GESTURE ENGINE</span>
                </div>
                {renderToggleRow(
                  '全局隔空手势控屏（MediaPipe）',
                  '开启前置摄像头手势识别，免触屏浏览食谱、社区与我的页面',
                  gestureEnabled,
                  () => {
                    const next = !gestureEnabled;
                    setGestureEnabled(next);
                    showToast(
                      next ? '已开启隔空手势控屏' : '已关闭隔空手势控屏',
                      next ? 'success' : 'info'
                    );
                  }
                )}
              </section>

              {/* 小厨 AI 引擎状态 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                      MANAGED AI ROUTER
                    </div>
                    <h4 className="text-[14px] font-bold text-[#42483F] mt-0.5 flex items-center gap-1.5">
                      <Bot className="w-4 h-4 text-[#91A982]" />
                      <span>小厨 AI 引擎托管状态</span>
                    </h4>
                    <p className="text-[11.5px] mt-1 leading-relaxed text-[#8A9185]">
                      小厨 AI 接口与密钥已由服务端 AES-256-GCM 加密托管并统一调度，前端不保存任何密钥。
                    </p>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10.5px] font-bold shrink-0">
                    已就绪
                  </span>
                </div>
              </section>

              {/* 版本与在线热更新 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                      HOT UPDATE
                    </div>
                    <h4 className="text-[14px] font-bold text-[#42483F] mt-0.5 flex items-center gap-1.5">
                      <CloudDownload className="w-4 h-4 text-[#91A982]" />
                      <span>版本与在线热更新</span>
                    </h4>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10.5px] font-bold shrink-0">
                    {updateCheckState === 'available' || swStatus === 'waiting'
                      ? '有新版本'
                      : '已是最新'}
                  </span>
                </div>

                <div className="p-3 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] space-y-1.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A9185]">当前版本</span>
                    <span className="font-mono font-bold text-[#42483F] zf-num">
                      v{currentVersion} · {currentBuildId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A9185]">离线缓存 (SW)</span>
                    <span className="font-semibold text-[#687063]">
                      {swStatus === 'waiting'
                        ? '新版本待刷新'
                        : swStatus === 'ready'
                          ? '运行中'
                          : '标准模式'}
                    </span>
                  </div>
                  {remoteVersionInfo?.notes && updateCheckState === 'available' && (
                    <div className="pt-1.5 border-t border-[#E8EFE3] text-[11px] text-[#5B7350]">
                      {remoteVersionInfo.notes}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={checkingUpdate || applyingUpdate}
                    onClick={handleCheckHotUpdate}
                    className="flex-1 py-2 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                    <span>{checkingUpdate ? '检查中…' : '检查更新'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={applyingUpdate}
                    onClick={handleApplyHotUpdate}
                    className="flex-1 py-2 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>{applyingUpdate ? '刷新中…' : '立即同步'}</span>
                  </button>
                </div>
              </section>

              {/* 后端 SQLite 数据存储 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                      BACKEND SQLITE
                    </div>
                    <h4 className="text-[14px] font-bold text-[#42483F] mt-0.5 flex items-center gap-1.5">
                      <Database className="w-4 h-4 text-[#91A982]" />
                      <span>服务端 SQLite 数据持久化</span>
                    </h4>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 ${
                      sqliteStatus.engine === 'error'
                        ? 'bg-[#FCECE8] text-[#D96B52]'
                        : 'bg-[#E8EFE3] text-[#5B7350]'
                    }`}
                  >
                    {sqliteStatus.engine === 'error'
                      ? '异常'
                      : sqliteStatus.ready
                        ? '运行中'
                        : '同步中'}
                  </span>
                </div>

                <div className="p-3 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] space-y-2 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A9185]">数据库体积</span>
                    <span className="font-mono font-bold text-[#42483F] zf-num">
                      {sqliteStatus.dbSizeBytes > 0
                        ? `${(sqliteStatus.dbSizeBytes / 1024).toFixed(1)} KB`
                        : '计算中…'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8A9185]">持久化状态</span>
                    <span className="font-medium text-[#687063]">
                      {sqliteStatus.persistedOnServer !== false ? '已落盘服务端 SQLite' : '等待同步'}
                      {sqliteStatus.lastSyncedAt ? ` · ${sqliteStatus.lastSyncedAt}` : ''}
                    </span>
                  </div>

                  {sqliteStatus.tables.length > 0 && (
                    <div className="pt-2 border-t border-[#E8EFE3] grid grid-cols-3 gap-1.5">
                      {sqliteStatus.tables.slice(0, 9).map((stat) => (
                        <div
                          key={stat.table}
                          className="px-2 py-1.5 rounded-lg bg-white border border-[#E8EFE3] flex items-center justify-between gap-1"
                        >
                          <span className="text-[10.5px] text-[#8A9185] truncate" title={stat.table}>
                            {stat.label}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-[#42483F] zf-num">
                            {stat.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!sqliteStatus.ready}
                    onClick={() => void exportSqliteDatabase()}
                    className="flex-1 py-2 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>导出 .sqlite</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshSqliteStats()}
                    className="px-4 py-2 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063] text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>刷新</span>
                  </button>
                </div>

                {!confirmResetSqlite ? (
                  <button
                    type="button"
                    disabled={!sqliteStatus.ready || resettingSqlite}
                    onClick={() => setConfirmResetSqlite(true)}
                    className="w-full py-2 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3]/60 border border-[#E8EFE3] text-[#687063] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>重置当前账号数据为初始种子</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-[14px] bg-[#FDF1E8] border border-[#E99A68]/40 space-y-2">
                    <p className="text-[11.5px] font-medium text-[#42483F]">
                      确认将当前账号的冰箱、打卡、草稿与偏好重置为初始种子数据吗？（不影响其他账号）
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetSqlite(false)}
                        className="flex-1 py-1.5 rounded-full bg-white text-[#42483F] text-[11.5px] font-semibold cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={resettingSqlite}
                        onClick={() => {
                          setResettingSqlite(true);
                          setConfirmResetSqlite(false);
                          void resetSqliteDatabase().finally(() => setResettingSqlite(false));
                        }}
                        className="flex-1 py-1.5 rounded-full bg-[#D96B52] text-white text-[11.5px] font-bold cursor-pointer"
                      >
                        确认重置
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* 账号与退出登录 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-start gap-2">
                  <Shield className="w-4 h-4 text-[#91A982] mt-0.5 shrink-0" />
                  <div>
                    <h4 className="text-[14px] font-bold text-[#42483F]">账号与切换登录</h4>
                    <p className="text-[11.5px] mt-1 leading-relaxed text-[#8A9185]">
                      当前登录账号：<strong className="text-[#42483F]">{authUser?.username ?? '-'}</strong>（{profile.nickname}），所有厨房数据均独立保存在后端 SQLite 中。
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    logout();
                  }}
                  className="w-full py-2.5 rounded-full bg-[#FCECE8] hover:bg-[#F9DFD8] border border-[#D96B52]/35 text-[#D96B52] text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>退出登录 / 切换账号</span>
                </button>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
