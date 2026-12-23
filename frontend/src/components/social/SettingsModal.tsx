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
  Smartphone,
  Users,
} from 'lucide-react';
import { buildApiUrl } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import {
  checkForAndroidApkUpdate,
  DEFAULT_APK_DOWNLOAD_URL,
  fetchAndroidReleaseInfo,
  formatFileSize,
  getLocalNativeAppInfo,
  isAndroidNativeShell,
  triggerOpenApkUpdateModal,
  type AndroidReleaseInfo,
  type NativeAppInfo,
} from '../../services/appUpdater';
import { DISLIKE_OPTIONS, PERSONA_OPTIONS } from '../../data/mockData';
import { SubPageHeader } from '../common/SubPageHeader';
import type { DietGoal, SaltLevel, SpiceLevel } from '../../types';

const SPICE_OPTIONS: SpiceLevel[] = ['不辣', '微辣', '中辣', '特辣', '爆辣'];
const SALT_OPTIONS: SaltLevel[] = ['清淡', '适中', '浓郁'];
const DIET_OPTIONS: DietGoal[] = ['正常均衡', '减脂轻食', '增肌高蛋白', '重口解馋'];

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
  const prefs: PrivacyNotifyPrefs = {
    ...DEFAULT_PREFS,
    ...(profile.privacyPrefs ?? {}),
  };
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

  // Android 原生 APK 更新状态
  const isAndroidShell = isAndroidNativeShell();
  const [nativeAppInfo, setNativeAppInfo] = useState<NativeAppInfo | null>(null);
  const [remoteApkInfo, setRemoteApkInfo] = useState<AndroidReleaseInfo | null>(null);
  const [checkingApk, setCheckingApk] = useState(false);

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open,
    onClose,
  });

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setConfirmResetSqlite(false);
    void refreshSqliteStats();

    if (isAndroidShell) {
      void getLocalNativeAppInfo().then((info) => setNativeAppInfo(info));
    }
    void fetchAndroidReleaseInfo()
      .then((info) => setRemoteApkInfo(info))
      .catch(() => undefined);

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
  }, [open, initialMode, refreshSqliteStats, isAndroidShell]);

  useEffect(() => {
    const onSwUpdate = () => {
      setSwStatus('waiting');
      setUpdateCheckState('available');
    };
    window.addEventListener('zf-sw-update', onSwUpdate);
    return () => window.removeEventListener('zf-sw-update', onSwUpdate);
  }, []);

  if (!open) return null;

  const PREF_LABELS: Record<keyof PrivacyNotifyPrefs, string> = {
    dmAlerts: '私信与互动消息提醒',
    expiryAlerts: '临期食材保质期提醒',
    publicNewPosts: '新作品默认公开',
    allowDmFromAll: '允许厨友向我发起私信',
  };

  const updatePref = (key: keyof PrivacyNotifyPrefs) => {
    const next: PrivacyNotifyPrefs = { ...prefs, [key]: !prefs[key] };
    void updateProfile({ privacyPrefs: next })
      .then(() => {
        showToast(
          `${PREF_LABELS[key]}已${next[key] ? '开启' : '关闭'}`,
          next[key] ? 'success' : 'info'
        );
      })
      .catch(() => {});
  };

  const toggleDislike = (item: string) => {
    const exists = profile.dislikes.includes(item);
    void updateProfile({
      dislikes: exists
        ? profile.dislikes.filter((d) => d !== item)
        : [...profile.dislikes, item],
    }).catch(() => {});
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
        showToast(`发现新版本 ${remoteVersion}`, 'success');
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

  const handleCheckApkUpdate = async () => {
    if (checkingApk) return;
    setCheckingApk(true);
    try {
      const res = await checkForAndroidApkUpdate();
      setNativeAppInfo(res.localInfo);
      setRemoteApkInfo(res.remoteInfo);
      if (!res.remoteInfo.available) {
        showToast('暂未发布新版安装包', 'info');
      } else if (res.hasUpdate) {
        showToast(`发现新版本安装包 ${res.remoteInfo.versionName}`, 'success');
        triggerOpenApkUpdateModal({
          localInfo: res.localInfo,
          remoteInfo: res.remoteInfo,
        });
      } else {
        showToast(
          res.localInfo
            ? `当前客户端版本 ${res.localInfo.versionName} 已是最新`
            : `最新安装包版本为 ${res.remoteInfo.versionName}`,
          'info'
        );
      }
    } catch {
      showToast('检查安装包更新失败，请检查网络', 'warning');
    } finally {
      setCheckingApk(false);
    }
  };

  const handleApplyHotUpdate = async () => {
    if (applyingUpdate) return;
    setApplyingUpdate(true);
    showToast('正在切换至最新线上版本…', 'info');

    let reloaded = false;
    const doReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    try {
      let clearedBySw = false;
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', doReload, {
          once: true,
        });
        const reg = await navigator.serviceWorker.getRegistration();
        const targetWorker = reg?.active ?? navigator.serviceWorker.controller ?? null;
        if (targetWorker) {
          clearedBySw = await new Promise<boolean>((resolve) => {
            const timeoutId = window.setTimeout(() => resolve(false), 1200);
            try {
              const channel = new MessageChannel();
              channel.port1.onmessage = () => {
                window.clearTimeout(timeoutId);
                resolve(true);
              };
              targetWorker.postMessage({ type: 'CLEAR_ALL_WEB_CACHES' }, [channel.port2]);
            } catch {
              window.clearTimeout(timeoutId);
              targetWorker.postMessage({ type: 'CLEAR_ALL_WEB_CACHES' });
              resolve(false);
            }
          });
        }
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        await reg?.update().catch(() => undefined);
      }

      // 仅当无活跃 SW 接管清理时，由页面兜底清缓存并补回 offline.html
      if (!clearedBySw && 'caches' in window) {
        const keys = await caches.keys();
        const pageCacheNames = keys.filter((k) => k.startsWith('zhangfan-pages'));
        await Promise.all(
          keys
            .filter(
              (k) =>
                k.startsWith('zhangfan-pages') ||
                k.startsWith('zhangfan-static') ||
                k.startsWith('zhangfan-media')
            )
            .map((k) => caches.delete(k))
        );
        await Promise.all(
          pageCacheNames.map(async (name) => {
            try {
              const cache = await caches.open(name);
              await cache.add(new Request('/offline.html', { cache: 'reload' }));
            } catch {
              // 断网时忽略
            }
          })
        );
      }
    } catch {
      // ignore
    }
    window.setTimeout(doReload, 350);
  };

  const renderToggleRow = (
    title: string,
    checked: boolean,
    onToggle: () => void
  ) => (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <div className="text-[13px] font-bold text-[#42483F]">{title}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={checked}
        onClick={onToggle}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
          checked ? 'bg-[#5B7350] justify-end' : 'bg-[#CFD7C9] justify-start'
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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'personalization' ? '口味与交互偏好' : '系统与账号设置'}
        tabIndex={-1}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={mode === 'personalization' ? '口味与交互偏好' : '系统与账号设置'}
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
              {/* 隔空手势快捷开关 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-1">
                <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#526A46] mb-1">
                  <Hand className="w-3.5 h-3.5" />
                  <span>隔空手势</span>
                </div>
                {renderToggleRow(
                  '隔空手势控屏',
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
                <h4 className="text-[14.5px] font-bold text-[#42483F]">
                  我的厨艺阶段
                </h4>
                <div className="space-y-1.5">
                  {PERSONA_OPTIONS.map((opt) => {
                    const active = profile.persona === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          void updateProfile({ persona: opt.id })
                            .then(() => {
                              showToast(`厨艺身份已更新为「${opt.label}」`, 'success');
                            })
                            .catch(() => {});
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
                            <span className="px-2 py-0.5 rounded-full bg-white text-[#526A46] text-[10px] font-semibold border border-[#E8EFE3]">
                              {opt.badge}
                            </span>
                          </div>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#526A46] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 口味、目标与人数 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-[14.5px] font-bold text-[#42483F]">
                    口味偏好与默认份量
                  </h4>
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
                          onClick={() => void updateProfile({ spiceLevel: level }).catch(() => {})}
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
                          onClick={() => void updateProfile({ saltLevel: level }).catch(() => {})}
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
                          onClick={() => void updateProfile({ dietGoal: goal }).catch(() => {})}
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
                      aria-label="减少默认做饭人数"
                      onClick={() =>
                        void updateProfile({
                          defaultServings: Math.max(1, profile.defaultServings - 1),
                        }).catch(() => {})
                      }
                      className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[14px] font-bold w-9 text-center text-[#526A46] zf-num">
                      {profile.defaultServings}人
                    </span>
                    <button
                      type="button"
                      aria-label="增加默认做饭人数"
                      onClick={() =>
                        void updateProfile({
                          defaultServings: Math.min(6, profile.defaultServings + 1),
                        }).catch(() => {})
                      }
                      className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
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
                <div className="pb-2 flex items-center gap-1.5 text-[12px] font-bold text-[#526A46]">
                  <Bell className="w-3.5 h-3.5" />
                  <span>通知与隐私</span>
                </div>
                {renderToggleRow(
                  '私信与互动消息提醒',
                  prefs.dmAlerts,
                  () => updatePref('dmAlerts')
                )}
                {renderToggleRow(
                  '临期食材保质期提醒',
                  prefs.expiryAlerts,
                  () => updatePref('expiryAlerts')
                )}
                {renderToggleRow(
                  '新作品默认公开',
                  prefs.publicNewPosts,
                  () => updatePref('publicNewPosts')
                )}
                {renderToggleRow(
                  '允许厨友向我发起私信',
                  prefs.allowDmFromAll,
                  () => updatePref('allowDmFromAll')
                )}
              </section>

              {/* 重新体验首次引导 */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  void resetOnboarding().catch(() => {});
                }}
                className="w-full py-2.5 rounded-full bg-white hover:bg-[#E8EFE3]/60 border border-[#E8EFE3] text-[#42483F] text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4 text-[#526A46]" />
                <span>重新体验首次登录引导页</span>
              </button>
            </>
          ) : (
            <>
              {/* 隔空手势控屏 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-1">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#526A46] mb-1">
                  <Hand className="w-3.5 h-3.5" />
                  <span>隔空手势</span>
                </div>
                {renderToggleRow(
                  '全局隔空手势控屏',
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

              {/* 小厨智能引擎状态 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3]">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[14px] font-bold text-[#42483F] flex items-center gap-1.5">
                    <Bot className="w-4 h-4 text-[#526A46]" />
                    <span>小厨智能助手</span>
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#526A46] text-[10.5px] font-bold shrink-0">
                    已就绪
                  </span>
                </div>
              </section>

              {/* 版本与在线热更新 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[14px] font-bold text-[#42483F] flex items-center gap-1.5">
                    <CloudDownload className="w-4 h-4 text-[#526A46]" />
                    <span>版本与在线更新</span>
                  </h4>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#526A46] text-[10.5px] font-bold shrink-0">
                    {updateCheckState === 'available' || swStatus === 'waiting'
                      ? '有新版本'
                      : '已是最新'}
                  </span>
                </div>

                <div className="p-3 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] space-y-1.5 text-[11.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#616A5D]">当前版本</span>
                    <span className="font-mono font-bold text-[#42483F] zf-num">
                      版本 {currentVersion}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#616A5D]">离线缓存</span>
                    <span className="font-semibold text-[#5B6356]">
                      {swStatus === 'waiting'
                        ? '新版本待刷新'
                        : swStatus === 'ready'
                          ? '运行中'
                          : '标准模式'}
                    </span>
                  </div>
                  {remoteVersionInfo?.notes && updateCheckState === 'available' && (
                    <div className="pt-1.5 border-t border-[#E8EFE3] text-[11px] text-[#526A46]">
                      {remoteVersionInfo.notes}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={checkingUpdate || applyingUpdate}
                    onClick={handleCheckHotUpdate}
                    className="flex-1 py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                    <span>{checkingUpdate ? '检查中…' : '检查网页更新'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={applyingUpdate}
                    onClick={handleApplyHotUpdate}
                    className="flex-1 py-2.5 rounded-full bg-[#5B7350] hover:bg-[#4B6141] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>{applyingUpdate ? '刷新中…' : '立即同步'}</span>
                  </button>
                </div>

                {/* 安卓安装包更新区 */}
                <div className="pt-3 border-t border-[#E8EFE3] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#42483F]">
                      <Smartphone className="w-4 h-4 text-[#526A46]" />
                      <span>手机客户端更新</span>
                    </div>
                    {isAndroidShell &&
                      nativeAppInfo &&
                      remoteApkInfo?.available &&
                      remoteApkInfo.versionCode > nativeAppInfo.versionCode && (
                        <span className="px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#9A4A20] text-[10px] font-bold">
                          有新版安装包
                        </span>
                      )}
                  </div>

                  {isAndroidShell ? (
                    <>
                      <div className="p-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] space-y-1 text-[11.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#616A5D]">当前客户端</span>
                          <span className="font-mono font-bold text-[#42483F] zf-num">
                            {nativeAppInfo
                              ? `版本 ${nativeAppInfo.versionName}`
                              : '读取中…'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#616A5D]">线上最新版</span>
                          <span className="font-mono font-bold text-[#526A46] zf-num">
                            {remoteApkInfo?.available
                              ? `版本 ${remoteApkInfo.versionName}${
                                  remoteApkInfo.sizeBytes > 0
                                    ? ` · ${formatFileSize(remoteApkInfo.sizeBytes)}`
                                    : ''
                                }`
                              : '点击下方检查'}
                          </span>
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={checkingApk}
                          onClick={() => void handleCheckApkUpdate()}
                          className="flex-1 py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${checkingApk ? 'animate-spin' : ''}`} />
                          <span>{checkingApk ? '检测中…' : '检查安装包更新'}</span>
                        </button>
                        {remoteApkInfo?.available &&
                          nativeAppInfo &&
                          remoteApkInfo.versionCode > nativeAppInfo.versionCode && (
                            <button
                              type="button"
                              onClick={() =>
                                triggerOpenApkUpdateModal({
                                  localInfo: nativeAppInfo,
                                  remoteInfo: remoteApkInfo,
                                })
                              }
                              className="flex-1 py-2.5 rounded-full bg-[#5B7350] hover:bg-[#4B6141] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>一键下载安装</span>
                            </button>
                          )}
                      </div>
                    </>
                  ) : (
                    <a
                      href={(() => {
                        const raw = remoteApkInfo?.downloadUrl || DEFAULT_APK_DOWNLOAD_URL;
                        return /^https?:\/\//i.test(raw) ? raw : buildApiUrl(raw);
                      })()}
                      download="zhangfan-latest.apk"
                      className="w-full py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#526A46]" />
                      <span>
                        {remoteApkInfo?.available
                          ? `下载手机客户端（版本 ${remoteApkInfo.versionName}）`
                          : '下载最新手机客户端'}
                      </span>
                    </a>
                  )}
                </div>
              </section>

              {/* 数据库存储 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-[14px] font-bold text-[#42483F] flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-[#526A46]" />
                    <span>云端数据存储</span>
                  </h4>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold shrink-0 ${
                      sqliteStatus.engine === 'error'
                        ? 'bg-[#FCECE8] text-[#C04832]'
                        : 'bg-[#E8EFE3] text-[#526A46]'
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
                    <span className="text-[#616A5D]">数据体积</span>
                    <span className="font-mono font-bold text-[#42483F] zf-num">
                      {sqliteStatus.dbSizeBytes > 0
                        ? `${(sqliteStatus.dbSizeBytes / 1024).toFixed(1)} 千字节`
                        : '计算中…'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#616A5D]">存储状态</span>
                    <span className="font-medium text-[#5B6356]">
                      {sqliteStatus.persistedOnServer !== false ? '已同步云端数据库' : '等待同步'}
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
                          <span className="text-[10.5px] text-[#616A5D] truncate">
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
                    <span>导出数据备份</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void refreshSqliteStats()}
                    className="px-4 py-2 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] text-[#5B6356] text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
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
                    className="w-full py-2 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3]/60 border border-[#E8EFE3] text-[#5B6356] text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>重置当前账号数据</span>
                  </button>
                ) : (
                  <div className="p-3 rounded-[14px] bg-[#FDF1E8] border border-[#E99A68]/40 space-y-2">
                    <p className="text-[11.5px] font-medium text-[#42483F]">
                      确认重置当前账号的冰箱、打卡、草稿与偏好吗？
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
                          void resetSqliteDatabase()
                            .catch(() => {})
                            .finally(() => setResettingSqlite(false));
                        }}
                        className="flex-1 py-1.5 rounded-full bg-[#C04832] text-white text-[11.5px] font-bold cursor-pointer"
                      >
                        确认重置
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* 账号与退出登录 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#526A46] shrink-0" />
                  <h4 className="text-[14px] font-bold text-[#42483F]">
                    当前账号：{authUser?.username ?? '-'}
                  </h4>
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
