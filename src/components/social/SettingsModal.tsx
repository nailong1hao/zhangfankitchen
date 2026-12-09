import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CloudDownload,
  Database,
  Download,
  Eye,
  EyeOff,
  Flame,
  LayoutGrid,
  Minus,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DISLIKE_OPTIONS, PERSONA_OPTIONS } from '../../data/mockData';
import type { DietGoal, SaltLevel, SpiceLevel, ThemeConfig, ThemeId, UiStyleId } from '../../types';

const SPICE_OPTIONS: SpiceLevel[] = ['不辣', '微辣', '中辣', '特辣', '爆辣'];
const SALT_OPTIONS: SaltLevel[] = ['清淡', '适中', '浓郁'];
const DIET_OPTIONS: DietGoal[] = ['正常均衡', '减脂轻食', '增肌高蛋白', '重口解馋'];
const QUICK_MODELS = ['gpt-4o-mini', 'deepseek-chat', 'qwen-plus'];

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
    themeId,
    themes,
    setThemeId,
    uiStyleId,
    uiStyles,
    setUiStyleId,
    profile,
    updateProfile,
    resetOnboarding,
    clearLocalCache,
    showToast,
    sqliteStatus,
    exportSqliteDatabase,
    importSqliteDatabase,
    refreshSqliteStats,
    resetSqliteDatabase,
  } = useApp();

  const [mode, setMode] = useState<'personalization' | 'system'>(initialMode);
  const [apiBaseUrl, setApiBaseUrl] = useState(profile.apiBaseUrl);
  const [apiKey, setApiKey] = useState(profile.apiKey);
  const [apiModel, setApiModel] = useState(profile.apiModel || 'gpt-4o-mini');
  const [showKey, setShowKey] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmResetSqlite, setConfirmResetSqlite] = useState(false);
  const [importingSqlite, setImportingSqlite] = useState(false);
  const [resettingSqlite, setResettingSqlite] = useState(false);
  const sqliteFileInputRef = useRef<HTMLInputElement | null>(null);

  // 在线热更新与 Service Worker 状态
  const currentVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
  const currentBuildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev-local';
  const [swStatus, setSwStatus] = useState<'ready' | 'waiting' | 'unsupported'>('unsupported');
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateCheckState, setUpdateCheckState] = useState<'idle' | 'latest' | 'available' | 'error'>('idle');
  const [remoteVersionInfo, setRemoteVersionInfo] = useState<{
    version: string;
    buildId: string;
    buildTime?: string;
    notes?: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setApiBaseUrl(profile.apiBaseUrl);
    setApiKey(profile.apiKey);
    setApiModel(profile.apiModel || 'gpt-4o-mini');
    setConfirmClear(false);
    setConfirmResetSqlite(false);
    refreshSqliteStats();

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg?.waiting) {
            setSwStatus('waiting');
          } else if (reg?.active || navigator.serviceWorker.controller) {
            setSwStatus('ready');
          } else {
            setSwStatus('ready');
          }
        })
        .catch(() => setSwStatus('unsupported'));
    } else {
      setSwStatus('unsupported');
    }
  }, [open, initialMode, profile.apiBaseUrl, profile.apiKey, profile.apiModel]);

  useEffect(() => {
    const onSwUpdate = () => {
      setSwStatus('waiting');
      setUpdateCheckState('available');
    };
    window.addEventListener('zf-sw-update', onSwUpdate);
    return () => window.removeEventListener('zf-sw-update', onSwUpdate);
  }, []);

  if (!open) return null;

  const modernThemes = themes.filter((t) => t.tone === 'modern');
  const warmThemes = themes.filter((t) => t.tone === 'warm');
  const coolThemes = themes.filter((t) => t.tone === 'cool');
  const isModernStyle = uiStyleId === 'modern';

  const handleSelectStyle = (id: UiStyleId, name: string) => {
    setUiStyleId(id);
    showToast(`界面风格已切换为「${name}」`, 'success');
  };

  const handleSelectTheme = (id: ThemeId, name: string) => {
    setThemeId(id);
    showToast(`色盘已切换为「${name}」`, 'success');
  };

  const toggleDislike = (item: string) => {
    const exists = profile.dislikes.includes(item);
    updateProfile({
      dislikes: exists
        ? profile.dislikes.filter((d) => d !== item)
        : [...profile.dislikes, item],
    });
  };

  const handleSaveApiConfig = () => {
    updateProfile({
      apiBaseUrl: apiBaseUrl.trim().replace(/\/+$/, ''),
      apiKey: apiKey.trim(),
      apiModel: apiModel.trim() || 'gpt-4o-mini',
    });
    showToast(
      apiKey.trim()
        ? '自定义 AI 接口配置已保存，小厨已连接外部引擎'
        : '已保存，当前使用内置离线智能引擎',
      'success'
    );
  };

  const handleResetApiToOffline = () => {
    setApiBaseUrl('');
    setApiKey('');
    setApiModel('gpt-4o-mini');
    updateProfile({ apiBaseUrl: '', apiKey: '', apiModel: 'gpt-4o-mini' });
    showToast('已切换回内置离线智能引擎', 'info');
  };

  const handleCheckHotUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const resp = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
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

      if (isNewBuild || isNewVersion || hasWaitingSw) {
        setRemoteVersionInfo({
          version: remoteVersion,
          buildId: remoteBuildId || currentBuildId,
          buildTime: data.buildTime,
          notes: data.notes,
        });
        setUpdateCheckState('available');
        showToast(`发现线上新版本 v${remoteVersion} (${remoteBuildId || '最新'})`, 'success');
      } else {
        setRemoteVersionInfo({
          version: remoteVersion,
          buildId: remoteBuildId || currentBuildId,
          buildTime: data.buildTime,
          notes: data.notes,
        });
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
        if (reg?.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
        reg?.active?.postMessage({ type: 'CLEAR_PAGES_CACHE' });
        await reg?.update().catch(() => undefined);
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith('zhangfan-pages'))
            .map((k) => caches.delete(k))
        );
      }
    } catch {
      // 即使清理缓存异常也直接刷新
    }
    window.setTimeout(() => {
      window.location.reload();
    }, 180);
  };

  const isCustomAiActive = Boolean(profile.apiKey.trim() && profile.apiBaseUrl.trim());

  const renderStyleMiniPreview = (id: UiStyleId) => {
    if (id === 'modern') {
      return (
        <div
          className="w-full h-14 p-1.5 flex flex-col justify-between mb-2 relative overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, var(--bg-page) 0%, var(--bg-soft) 100%)',
            border: '1px solid var(--glass-border, var(--border-strong))',
            borderRadius: '11px',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className="h-1.5 w-9 block rounded-full"
              style={{ backgroundColor: 'var(--text-primary)', opacity: 0.78 }}
            />
            <span
              className="h-2.5 w-7 block rounded-full"
              style={{
                backgroundColor: 'var(--brand)',
                backgroundImage: 'var(--gradient-btn)',
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-1">
            <span
              className="h-3 block"
              style={{
                backgroundColor: 'var(--glass-bg, var(--bg-card))',
                border: '1px solid var(--glass-border, var(--border))',
                borderRadius: '6px',
              }}
            />
            <span
              className="h-3 block"
              style={{
                backgroundColor: 'var(--brand-soft)',
                border: '1px solid var(--glass-border, var(--border))',
                borderRadius: '6px',
              }}
            />
          </div>
          {/* 悬浮毛玻璃胶囊底部导航示意 */}
          <div
            className="mx-auto w-[78%] h-2.5 px-1.5 flex items-center justify-around rounded-full"
            style={{
              backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
              border: '1px solid var(--glass-border, var(--border-strong))',
              boxShadow: '0 2px 6px rgba(15, 23, 42, 0.14)',
            }}
          >
            <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-muted)', opacity: 0.65 }} />
            <span className="w-3.5 h-1 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />
            <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-muted)', opacity: 0.65 }} />
          </div>
        </div>
      );
    }

    const r = id === 'editorial' ? '3px' : id === 'architectural' ? '6px' : '0px';
    const bw = id === 'swiss' ? '1.5px' : '1px';
    const sh = id === 'swiss' ? '2px 2px 0 var(--ink-strong)' : 'none';
    const btnBg = id === 'architectural' ? 'var(--surface-contrast)' : 'var(--brand)';
    return (
      <div
        className="w-full h-14 p-1.5 flex flex-col justify-between mb-2"
        style={{
          backgroundColor: 'var(--bg-page)',
          border: `${bw} solid var(--border-strong)`,
          borderRadius: r,
          boxShadow: sh,
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="h-1.5 w-9 block"
            style={{
              backgroundColor: 'var(--text-primary)',
              borderRadius: id === 'swiss' ? '0px' : '1px',
            }}
          />
          <span
            className="h-2.5 w-6 block"
            style={{
              backgroundColor: btnBg,
              borderRadius: r,
            }}
          />
        </div>
        <div className="grid grid-cols-2 gap-1">
          <span
            className="h-4 block"
            style={{
              backgroundColor: 'var(--bg-card)',
              border: `${bw} solid var(--border)`,
              borderRadius: r,
            }}
          />
          <span
            className="h-4 block"
            style={{
              backgroundColor: 'var(--bg-soft)',
              border: `${bw} solid var(--border)`,
              borderRadius: r,
            }}
          />
        </div>
        <span
          className="w-full h-1.5 block"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderTop: `${bw} solid var(--border-strong)`,
          }}
        />
      </div>
    );
  };

  const renderThemeSwatchCard = (t: ThemeConfig, fullSpan = false) => {
    const active = themeId === t.id;
    const isDark = Boolean(t.isDark);
    const isModernTheme = t.tone === 'modern';
    const titleColor = isDark ? '#F1F5F9' : t.tone === 'cool' ? '#141D1B' : '#1C1917';
    const subColor = isDark ? '#94A3B8' : t.tone === 'cool' ? '#495668' : '#575049';

    return (
      <button
        key={t.id}
        type="button"
        onClick={() => handleSelectTheme(t.id, t.name)}
        className={`relative p-3 text-left transition-all cursor-pointer ${fullSpan ? 'col-span-2' : ''}`}
        style={{
          backgroundColor: t.preview.bg,
          border: `${active ? '1.5px' : '1px'} solid ${active ? t.preview.brand : t.preview.border}`,
          borderRadius: 'var(--r-btn)',
          boxShadow: active ? `0 0 0 1px ${t.preview.brand}33` : 'none',
        }}
      >
        {isModernTheme ? (
          /* 现代色盘迷你界面卡片示意：深/浅玻璃卡 + 亮色按钮 */
          <div
            className="w-full p-1.5 mb-2 flex items-center justify-between gap-1.5"
            style={{
              backgroundColor: t.preview.card,
              border: `1px solid ${t.preview.border}`,
              borderRadius: '8px',
            }}
          >
            <div className="space-y-1 flex-1 min-w-0">
              <span
                className="block h-1.5 w-10 rounded-full"
                style={{ backgroundColor: isDark ? '#E2E8F0' : '#1E293B', opacity: 0.85 }}
              />
              <span
                className="block h-1 w-7 rounded-full"
                style={{ backgroundColor: isDark ? '#94A3B8' : '#64748B', opacity: 0.6 }}
              />
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span
                className="w-2 h-2 rounded-full block"
                style={{ backgroundColor: t.preview.accent }}
              />
              <span
                className="h-3 w-6 rounded-full block"
                style={{ backgroundColor: t.preview.brand }}
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 mb-2">
            <span className="w-4 h-2.5 block" style={{ backgroundColor: t.preview.brand }} />
            <span className="w-3.5 h-2.5 block" style={{ backgroundColor: t.preview.accent }} />
            <span
              className="w-3.5 h-2.5 block"
              style={{ backgroundColor: t.preview.soft, border: `1px solid ${t.preview.border}` }}
            />
          </div>
        )}

        <div className="flex items-center gap-1.5 pr-5">
          <div className="text-[13px] font-bold zf-display truncate" style={{ color: titleColor }}>
            {t.name}
          </div>
          {isDark && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold rounded-full shrink-0"
              style={{
                backgroundColor: 'rgba(148, 163, 184, 0.2)',
                color: '#E2E8F0',
                border: '1px solid rgba(148, 163, 184, 0.35)',
              }}
            >
              <Moon className="w-2.5 h-2.5" />
              暗色
            </span>
          )}
          {isModernTheme && !isDark && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[9px] font-bold rounded-full shrink-0"
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.06)',
                color: '#334155',
                border: '1px solid rgba(15, 23, 42, 0.1)',
              }}
            >
              <Sun className="w-2.5 h-2.5" />
              亮色
            </span>
          )}
        </div>
        <div className="text-[10px] mt-0.5 line-clamp-1" style={{ color: subColor }}>
          {t.subtitle}
        </div>
        {active && (
          <span
            className="absolute top-2 right-2 w-4 h-4 flex items-center justify-center"
            style={{
              backgroundColor: t.preview.brand,
              color: '#FFFFFF',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Check className="w-2.5 h-2.5" strokeWidth={3} />
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
      style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[404px] h-[88vh] sm:h-[780px] max-h-[90vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
        style={{ backgroundColor: 'var(--bg-page)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部栏 */}
        <div
          className="px-4 pt-4 pb-3 border-b shrink-0"
          style={{
            backgroundColor: isModernStyle ? 'var(--glass-bg-strong, var(--bg-card))' : 'var(--bg-card)',
            backdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(170%)' : undefined,
            borderColor: 'var(--border)',
            borderBottomWidth: 'var(--border-w)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="zf-eyebrow">
                {mode === 'personalization' ? 'APPEARANCE & TASTE' : 'ENGINE & SYSTEM'}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                {mode === 'personalization' ? (
                  <Palette className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                ) : (
                  <Settings className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                )}
                <h3 className="text-[16px] font-bold zf-display" style={{ color: 'var(--text-primary)' }}>
                  {mode === 'personalization' ? '个性化外观与口味' : '系统与小厨 AI 设置'}
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭设置弹窗"
              className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 顶部模式分段切换 */}
          <div
            className="grid grid-cols-2 p-0.5"
            style={{
              backgroundColor: 'var(--bg-soft)',
              border: 'var(--border-w) solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <button
              type="button"
              onClick={() => setMode('personalization')}
              className="py-1.5 text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              style={{
                borderRadius: 'var(--r-chip)',
                backgroundColor: mode === 'personalization' ? 'var(--bg-card)' : 'transparent',
                color: mode === 'personalization' ? 'var(--text-primary)' : 'var(--text-muted)',
                border: mode === 'personalization' ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
            >
              <Palette className="w-3.5 h-3.5" />
              个性化设置
            </button>
            <button
              type="button"
              onClick={() => setMode('system')}
              className="py-1.5 text-[12px] font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              style={{
                borderRadius: 'var(--r-chip)',
                backgroundColor: mode === 'system' ? 'var(--bg-card)' : 'transparent',
                color: mode === 'system' ? 'var(--text-primary)' : 'var(--text-muted)',
                border: mode === 'system' ? '1px solid var(--border-strong)' : '1px solid transparent',
              }}
            >
              <Bot className="w-3.5 h-3.5" />
              AI 接口与系统
            </button>
          </div>
        </div>

        {/* 内容区 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-safe">
          {mode === 'personalization' ? (
            <>
              {/* 模块 1：4 种界面风格实时切换（2x2 精致网格） */}
              <section className="zf-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="zf-eyebrow">INTERFACE STYLE · 4 SYSTEMS</div>
                    <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      界面风格体系
                    </h4>
                  </div>
                  <LayoutGrid className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {uiStyles.map((st) => {
                    const active = uiStyleId === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => handleSelectStyle(st.id, st.name)}
                        className="relative p-2.5 text-left transition-all cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-card)',
                          border: `var(--border-w) solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        {renderStyleMiniPreview(st.id)}
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12.5px] font-bold leading-tight truncate" style={{ color: 'var(--text-primary)' }}>
                            {st.name}
                          </span>
                          {st.id === 'modern' && (
                            <span
                              className="px-1.5 py-0.2 text-[9px] font-semibold rounded-full shrink-0"
                              style={{
                                backgroundColor: 'var(--brand)',
                                color: 'var(--text-on-brand, #FFFFFF)',
                              }}
                            >
                              新
                            </span>
                          )}
                        </div>
                        <div className="text-[9.5px] tracking-wider uppercase mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                          {st.enName}
                        </div>
                        {active && (
                          <span
                            className="absolute top-2 right-2 w-4 h-4 flex items-center justify-center"
                            style={{
                              backgroundColor: 'var(--brand)',
                              color: 'var(--text-on-brand, #FFFFFF)',
                              borderRadius: 'var(--r-chip)',
                            }}
                          >
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {uiStyles.find((s) => s.id === uiStyleId)?.desc}
                </p>
              </section>

              {/* 模块 2：6 套主题色盘实时切换（现代专属 + 低饱和暖调 + 低饱和冷调） */}
              <section className="zf-card p-4 space-y-3.5">
                <div>
                  <div className="zf-eyebrow">COLOR PALETTE · 6 THEMES</div>
                  <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    主题色盘与暗色模式
                  </h4>
                </div>

                {/* 现代专属：晴空微光 / 午夜琉璃 */}
                {modernThemes.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                      <span className="inline-flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                        现代专属 · 晴空微光 / 午夜琉璃
                      </span>
                      <span className="zf-eyebrow">MODERN</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {modernThemes.map((t) => renderThemeSwatchCard(t))}
                    </div>
                  </div>
                )}

                {/* 低饱和暖调（3套） */}
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="text-[11px] font-semibold flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                    <span>低饱和暖调 · 陶土、亚麻与蜜黄（{warmThemes.length}套）</span>
                    <span className="zf-eyebrow">WARM</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {warmThemes.map((t, idx) =>
                      renderThemeSwatchCard(t, warmThemes.length % 2 === 1 && idx === warmThemes.length - 1)
                    )}
                  </div>
                </div>

                {/* 低饱和冷调（1套） */}
                <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="text-[11px] font-semibold flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                    <span>低饱和冷调 · 深海岩蓝（{coolThemes.length}套）</span>
                    <span className="zf-eyebrow">COOL</span>
                  </div>
                  <div className={coolThemes.length === 1 ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                    {coolThemes.map((t) => renderThemeSwatchCard(t))}
                  </div>
                </div>
              </section>

              {/* 厨艺阶段 */}
              <section className="zf-card p-4 space-y-2.5">
                <div>
                  <div className="zf-eyebrow">COOKING STAGE</div>
                  <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    我的厨艺阶段
                  </h4>
                </div>
                <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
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
                        className="w-full flex items-center gap-3 py-2.5 px-2 text-left transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                              {opt.label}
                            </span>
                            <span className="zf-chip px-1.5 py-0.5 text-[10px] font-medium">
                              {opt.badge}
                            </span>
                          </div>
                          <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {opt.description}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 口味、目标与人数 */}
              <section className="zf-card p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="zf-eyebrow">PREFERENCES</div>
                    <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      口味偏好与默认份量
                    </h4>
                  </div>
                  <Flame className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                </div>

                {/* 辣度 */}
                <div>
                  <div className="text-[11.5px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    辣度偏好
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SPICE_OPTIONS.map((level) => {
                      const active = profile.spiceLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => updateProfile({ spiceLevel: level })}
                          className={`px-3 py-1 text-[12px] font-semibold cursor-pointer ${
                            active ? 'zf-chip-active' : 'zf-chip'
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
                  <div className="text-[11.5px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    咸淡口味
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {SALT_OPTIONS.map((level) => {
                      const active = profile.saltLevel === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => updateProfile({ saltLevel: level })}
                          className={`py-1.5 text-[12px] font-semibold justify-center cursor-pointer ${
                            active ? 'zf-chip-active' : 'zf-chip'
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
                  <div className="text-[11.5px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    饮食目标
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {DIET_OPTIONS.map((goal) => {
                      const active = profile.dietGoal === goal;
                      return (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => updateProfile({ dietGoal: goal })}
                          className={`py-1.5 text-[12px] font-semibold justify-center cursor-pointer ${
                            active ? 'zf-chip-active' : 'zf-chip'
                          }`}
                        >
                          {goal}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 默认用餐人数 */}
                <div
                  className="flex items-center justify-between pt-3 border-t"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-1.5">
                    <Users className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                    <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      默认做饭人数
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateProfile({ defaultServings: Math.max(1, profile.defaultServings - 1) })
                      }
                      className="w-7 h-7 flex items-center justify-center cursor-pointer zf-btn-secondary"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[14px] font-bold w-9 text-center zf-num" style={{ color: 'var(--brand)' }}>
                      {profile.defaultServings}人
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateProfile({ defaultServings: Math.min(6, profile.defaultServings + 1) })
                      }
                      className="w-7 h-7 flex items-center justify-center cursor-pointer zf-btn-secondary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 忌口 */}
                <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                  <div className="text-[11.5px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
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
                          className="px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                          style={{
                            borderRadius: 'var(--r-chip)',
                            backgroundColor: active ? 'var(--danger-soft)' : 'var(--bg-card)',
                            color: active ? 'var(--danger)' : 'var(--text-secondary)',
                            border: `var(--border-w) solid ${active ? 'var(--danger)' : 'var(--border)'}`,
                          }}
                        >
                          {active ? `× ${item}` : item}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 重新体验首次引导 */}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  resetOnboarding();
                }}
                className="w-full py-2.5 text-[13px] font-semibold flex items-center justify-center gap-2 cursor-pointer zf-btn-secondary"
              >
                <RotateCcw className="w-4 h-4" />
                重新体验首次登录引导页
              </button>
            </>
          ) : (
            /* 系统与 OpenAI 兼容 API 配置 */
            <>
              <section className="zf-card p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="zf-eyebrow">OPENAI COMPATIBLE API</div>
                    <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      小厨 AI 引擎配置
                    </h4>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      留空即默认使用内置离线智能引擎，无需联网配置即可结合冰箱食材与口味推荐食谱。
                    </p>
                  </div>
                  <span
                    className="px-2 py-0.5 text-[10px] font-bold shrink-0"
                    style={{
                      borderRadius: 'var(--r-chip)',
                      backgroundColor: isCustomAiActive ? 'var(--brand-soft)' : 'var(--success-soft)',
                      color: isCustomAiActive ? 'var(--brand-strong)' : 'var(--success)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {isCustomAiActive ? '自定义 AI' : '离线引擎'}
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      API Base URL
                    </label>
                    <input
                      type="text"
                      value={apiBaseUrl}
                      onChange={(e) => setApiBaseUrl(e.target.value)}
                      placeholder="https://api.openai.com/v1"
                      className="w-full px-3 py-2 text-[12px] font-mono zf-input"
                    />
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      API Key（仅存本机）
                    </label>
                    <div className="relative">
                      <input
                        type={showKey ? 'text' : 'password'}
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        placeholder="sk-...（留空则走内置离线智能引擎）"
                        className="w-full pl-3 pr-10 py-2 text-[12px] font-mono zf-input"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((v) => !v)}
                        aria-label="切换密钥显隐"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11.5px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Model 模型名称
                    </label>
                    <input
                      type="text"
                      value={apiModel}
                      onChange={(e) => setApiModel(e.target.value)}
                      placeholder="gpt-4o-mini"
                      className="w-full px-3 py-2 text-[12px] font-mono zf-input"
                    />
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {QUICK_MODELS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setApiModel(m)}
                          className={`px-2 py-0.5 text-[10px] font-mono cursor-pointer ${
                            apiModel === m ? 'zf-chip-active' : 'zf-chip'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleResetApiToOffline}
                    className="px-3.5 py-2 text-[12px] font-semibold cursor-pointer zf-btn-secondary"
                  >
                    恢复离线模式
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveApiConfig}
                    className="flex-1 py-2 text-[13px] zf-btn-primary cursor-pointer"
                  >
                    保存 AI 配置
                  </button>
                </div>
              </section>

              {/* 版本与在线热更新 */}
              <section className="zf-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="zf-eyebrow">HOT UPDATE · ONLINE SHELL</div>
                    <h4 className="text-[14px] font-bold zf-display mt-0.5 flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <CloudDownload className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                      版本与在线热更新
                    </h4>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      已启用在线热更新与本地静态资源缓存，网页端发布新版本后无需重装 APK 即可一键同步。
                    </p>
                  </div>
                  <span
                    className="px-2 py-0.5 text-[10px] font-bold shrink-0"
                    style={{
                      borderRadius: 'var(--r-chip)',
                      backgroundColor:
                        updateCheckState === 'available' || swStatus === 'waiting'
                          ? 'var(--brand-soft)'
                          : 'var(--success-soft)',
                      color:
                        updateCheckState === 'available' || swStatus === 'waiting'
                          ? 'var(--brand-strong)'
                          : 'var(--success)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {updateCheckState === 'available' || swStatus === 'waiting'
                      ? '有新版本'
                      : '在线热更新已开启'}
                  </span>
                </div>

                <div
                  className="p-3 space-y-1.5 text-[11.5px]"
                  style={{
                    borderRadius: 'var(--r-btn)',
                    backgroundColor: 'var(--bg-soft)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>当前版本</span>
                    <span className="font-mono font-bold zf-num" style={{ color: 'var(--text-primary)' }}>
                      v{currentVersion} · {currentBuildId}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>离线缓存引擎 (SW)</span>
                    <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {swStatus === 'waiting'
                        ? '新版本已就绪（待刷新）'
                        : swStatus === 'ready'
                          ? '运行中 · 模型与资源已缓存'
                          : '当前环境未启用 SW'}
                    </span>
                  </div>
                  {updateCheckState === 'latest' && (
                    <div className="pt-1 text-[11px] font-medium" style={{ color: 'var(--success)' }}>
                      ✓ 当前已是最新版本，与线上服务保持同步
                    </div>
                  )}
                  {updateCheckState === 'error' && (
                    <div className="pt-1 text-[11px] font-medium" style={{ color: 'var(--danger)' }}>
                      未能连接到更新清单，请确认当前网络畅通
                    </div>
                  )}
                  {(updateCheckState === 'available' || swStatus === 'waiting') && (
                    <div
                      className="pt-1.5 mt-1 border-t space-y-1"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <div className="text-[11.5px] font-bold" style={{ color: 'var(--brand)' }}>
                        发现线上最新版：v{remoteVersionInfo?.version ?? currentVersion}
                        {remoteVersionInfo?.buildId ? ` · ${remoteVersionInfo.buildId}` : ''}
                      </div>
                      {remoteVersionInfo?.notes && (
                        <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {remoteVersionInfo.notes}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={checkingUpdate || applyingUpdate}
                    onClick={handleCheckHotUpdate}
                    className="flex-1 py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-secondary disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`} />
                    {checkingUpdate ? '正在检查…' : '检查更新'}
                  </button>
                  <button
                    type="button"
                    disabled={applyingUpdate}
                    onClick={handleApplyHotUpdate}
                    className="flex-1 py-2 text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-primary disabled:opacity-60"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    {applyingUpdate ? '正在刷新…' : '立即刷新至最新版'}
                  </button>
                </div>
              </section>

              {/* SQLite 端侧关系数据库 */}
              <section className="zf-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="zf-eyebrow">LOCAL SQLITE · WASM + INDEXEDDB</div>
                    <h4
                      className="text-[14px] font-bold zf-display mt-0.5 flex items-center gap-1.5"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <Database className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                      SQLite 端侧关系数据库
                    </h4>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      由 sql.js WASM 驱动真实 SQLite 关系库，并将完整二进制库自动持久化至 IndexedDB。
                    </p>
                  </div>
                  <span
                    className="px-2 py-0.5 text-[10px] font-bold shrink-0"
                    style={{
                      borderRadius: 'var(--r-chip)',
                      backgroundColor:
                        sqliteStatus.engine === 'error'
                          ? 'var(--danger-soft)'
                          : sqliteStatus.ready
                            ? 'var(--success-soft)'
                            : 'var(--brand-soft)',
                      color:
                        sqliteStatus.engine === 'error'
                          ? 'var(--danger)'
                          : sqliteStatus.ready
                            ? 'var(--success)'
                            : 'var(--brand-strong)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {sqliteStatus.engine === 'error'
                      ? '异常'
                      : sqliteStatus.ready
                        ? '运行中'
                        : '初始化中'}
                  </span>
                </div>

                <div
                  className="p-3 space-y-2 text-[11.5px]"
                  style={{
                    borderRadius: 'var(--r-btn)',
                    backgroundColor: 'var(--bg-soft)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>存储引擎</span>
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      sql.js WASM + IndexedDB 持久化
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>数据库体积</span>
                    <span className="font-mono font-bold zf-num" style={{ color: 'var(--text-primary)' }}>
                      {sqliteStatus.dbSizeBytes > 0
                        ? `${(sqliteStatus.dbSizeBytes / 1024).toFixed(1)} KB`
                        : '计算中…'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }}>持久化状态</span>
                    <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {sqliteStatus.persistedInIndexedDB ? '已落盘 IndexedDB' : '等待首次落盘'}
                      {sqliteStatus.lastSyncedAt ? ` · ${sqliteStatus.lastSyncedAt}` : ''}
                    </span>
                  </div>
                  {sqliteStatus.migratedFromLocalStorage && (
                    <div className="text-[11px] font-medium" style={{ color: 'var(--success)' }}>
                      ✓ 已自动迁移旧 localStorage 数据至 SQLite 关系表
                    </div>
                  )}
                  {sqliteStatus.errorMessage && (
                    <div className="text-[11px] font-medium" style={{ color: 'var(--danger)' }}>
                      {sqliteStatus.errorMessage}
                    </div>
                  )}

                  <div className="pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        核心关系表真实行数（SELECT COUNT(*)）
                      </span>
                      <button
                        type="button"
                        onClick={refreshSqliteStats}
                        className="text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{ color: 'var(--brand)' }}
                      >
                        <RefreshCw className="w-3 h-3" />
                        刷新统计
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {sqliteStatus.tables
                        .filter((t) =>
                          [
                            'ingredients',
                            'fridge_items',
                            'recipes',
                            'recipe_videos',
                            'check_ins',
                            'community_posts',
                            'challenges',
                            'creatives',
                            'chat_messages',
                          ].includes(t.table)
                        )
                        .map((stat) => (
                          <div
                            key={stat.table}
                            className="px-2 py-1.5 flex items-center justify-between gap-1"
                            style={{
                              borderRadius: '6px',
                              backgroundColor: 'var(--bg-card)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            <span
                              className="text-[10.5px] truncate"
                              style={{ color: 'var(--text-muted)' }}
                              title={stat.table}
                            >
                              {stat.label}
                            </span>
                            <span
                              className="text-[11px] font-mono font-bold zf-num"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {stat.count}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>

                <input
                  ref={sqliteFileInputRef}
                  type="file"
                  accept=".sqlite,.db,application/x-sqlite3,application/octet-stream"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setImportingSqlite(true);
                    void importSqliteDatabase(file).finally(() => setImportingSqlite(false));
                  }}
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!sqliteStatus.ready}
                    onClick={exportSqliteDatabase}
                    className="flex-1 py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-secondary disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    导出 .sqlite 文件
                  </button>
                  <button
                    type="button"
                    disabled={importingSqlite}
                    onClick={() => sqliteFileInputRef.current?.click()}
                    className="flex-1 py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-secondary disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {importingSqlite ? '导入中…' : '导入恢复'}
                  </button>
                </div>

                {!confirmResetSqlite ? (
                  <button
                    type="button"
                    disabled={!sqliteStatus.ready || resettingSqlite}
                    onClick={() => setConfirmResetSqlite(true)}
                    className="w-full py-2 text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-secondary disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    重置库为初始种子数据
                  </button>
                ) : (
                  <div
                    className="p-2.5 space-y-2"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: 'var(--bg-soft)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <p className="text-[11.5px] font-medium" style={{ color: 'var(--text-primary)' }}>
                      确认重建 SQLite 数据库并恢复内置食谱、食材与视频种子吗？
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmResetSqlite(false)}
                        className="flex-1 py-1.5 text-[11.5px] font-semibold cursor-pointer zf-btn-secondary"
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
                        className="flex-1 py-1.5 text-[11.5px] font-bold cursor-pointer zf-btn-primary"
                      >
                        确认重置库
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* 本地缓存与重置 */}
              <section className="zf-card p-4 space-y-3">
                <div>
                  <div className="zf-eyebrow">LOCAL STORAGE</div>
                  <h4 className="text-[14px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    数据与缓存管理
                  </h4>
                  <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    所有食谱收藏、冰箱库存、外观主题与社区动态均保存在本地设备存储中。
                  </p>
                </div>

                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="w-full py-2.5 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: 'var(--danger-soft)',
                      color: 'var(--danger)',
                      border: 'var(--border-w) solid var(--danger)',
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    清空本地缓存并恢复初始状态
                  </button>
                ) : (
                  <div
                    className="p-3 space-y-2.5"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: 'var(--danger-soft)',
                      border: 'var(--border-w) solid var(--danger)',
                    }}
                  >
                    <p className="text-[12px] font-medium" style={{ color: 'var(--danger)' }}>
                      确认清空全部本地数据并重新进入首次引导吗？
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="flex-1 py-2 text-[12px] font-semibold cursor-pointer zf-btn-secondary"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          clearLocalCache();
                        }}
                        className="flex-1 py-2 text-[12px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: 'var(--danger)',
                          color: 'var(--text-on-brand, #FFFFFF)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        确认清空
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
