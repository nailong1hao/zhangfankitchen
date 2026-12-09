import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Coffee,
  Flame,
  HeartHandshake,
  LayoutGrid,
  Minus,
  Moon,
  Palette,
  Plus,
  Snowflake,
  Sparkles,
  Sprout,
  Sun,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DISLIKE_OPTIONS, PERSONA_OPTIONS } from '../data/mockData';
import { ChefMascot } from '../components/FoodArt';
import type {
  CookingPersona,
  DietGoal,
  SaltLevel,
  SpiceLevel,
  ThemeConfig,
  UiStyleId,
  UiStyleMeta,
} from '../types';

const SPICE_OPTIONS: Array<{ value: SpiceLevel; level: string; hint: string }> = [
  { value: '不辣', level: 'LV.0', hint: '原汁原味' },
  { value: '微辣', level: 'LV.1', hint: '轻盈提香' },
  { value: '中辣', level: 'LV.2', hint: '家常过瘾' },
  { value: '特辣', level: 'LV.3', hint: '酣畅解馋' },
  { value: '爆辣', level: 'LV.4', hint: '川渝重辣' },
];

const SALT_OPTIONS: Array<{ value: SaltLevel; desc: string }> = [
  { value: '清淡', desc: '少盐原味，轻盈无负担' },
  { value: '适中', desc: '经典家常，咸鲜平衡' },
  { value: '浓郁', desc: '酱香醇厚，下饭首选' },
];

const DIET_GOAL_OPTIONS: Array<{ value: DietGoal; code: string; desc: string }> = [
  { value: '正常均衡', code: 'BALANCED', desc: '三餐均衡，顺应时令' },
  { value: '减脂轻食', code: 'FAT LOSS', desc: '温和控卡，高纤饱腹' },
  { value: '增肌高蛋白', code: 'PROTEIN', desc: '优质蛋白，恢复塑形' },
  { value: '重口解馋', code: 'COMFORT', desc: '地道烟火，治愈味蕾' },
];

const PERSONA_ICONS: Record<CookingPersona, React.ReactNode> = {
  novice: <Sprout size={18} strokeWidth={1.7} />,
  mom: <HeartHandshake size={18} strokeWidth={1.7} />,
  homecook: <UtensilsCrossed size={18} strokeWidth={1.7} />,
  fitness: <Activity size={18} strokeWidth={1.7} />,
  occasional: <Coffee size={18} strokeWidth={1.7} />,
};

const TOTAL_STEPS = 4;

interface StylePreviewCardProps {
  styleMeta: UiStyleMeta;
  selected: boolean;
  onSelect: () => void;
}

const StylePreviewCard: React.FC<StylePreviewCardProps> = ({ styleMeta, selected, onSelect }) => {
  const isModern = styleMeta.id === 'modern';
  const isSwiss = styleMeta.id === 'swiss';
  const isArch = styleMeta.id === 'architectural';
  const previewRadius = isModern
    ? '12px'
    : styleMeta.radiusPreview.endsWith('px')
      ? styleMeta.radiusPreview
      : '4px';
  const radiusLabel = isModern ? '20px 柔光玻璃' : `圆角 ${styleMeta.radiusPreview}`;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="relative text-left p-2.5 transition-all duration-150 cursor-pointer flex flex-col justify-between"
      style={{
        backgroundColor: selected ? 'var(--bg-elevated)' : 'var(--bg-card)',
        border: selected
          ? `1.5px solid var(--brand)`
          : `var(--border-w) solid var(--border)`,
        borderRadius: 'var(--r-card)',
        boxShadow: selected ? 'var(--shadow-card)' : 'none',
      }}
    >
      {/* 极简微缩版式示意图（直接呈现各风格的圆角、边框、阴影与按钮对比） */}
      {isModern ? (
        <div
          className="w-full h-14 p-1.5 mb-2 flex flex-col justify-between overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, var(--bg-page) 0%, var(--bg-soft) 100%)',
            border: '1px solid var(--glass-border, var(--border-strong))',
            borderRadius: previewRadius,
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div className="flex items-center justify-between gap-1">
            <span
              className="text-[8.5px] font-bold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Aa
            </span>
            <span
              className="h-2.5 w-7 rounded-full block"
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
          <div
            className="mx-auto w-[78%] h-2.5 px-1.5 flex items-center justify-around rounded-full"
            style={{
              backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
              border: '1px solid var(--glass-border, var(--border-strong))',
            }}
          >
            <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-muted)', opacity: 0.65 }} />
            <span className="w-3.5 h-1 rounded-full" style={{ backgroundColor: 'var(--brand)' }} />
            <span className="w-1 h-1 rounded-full" style={{ backgroundColor: 'var(--text-muted)', opacity: 0.65 }} />
          </div>
        </div>
      ) : (
        <div
          className="w-full h-14 p-1.5 mb-2 flex flex-col justify-between"
          style={{
            backgroundColor: 'var(--bg-page)',
            border: `${isSwiss ? '1.5px' : '1px'} solid var(--border-strong)`,
            borderRadius: previewRadius,
            boxShadow: isSwiss ? '2px 2px 0 var(--border-strong)' : 'none',
          }}
        >
          <div className="flex items-center justify-between">
            <span
              className="text-[8px] font-bold tracking-wider"
              style={{
                fontFamily:
                  styleMeta.id === 'editorial'
                    ? 'Georgia, serif'
                    : 'system-ui, sans-serif',
                color: 'var(--text-primary)',
              }}
            >
              Aa
            </span>
            <span
              className="h-1 w-6"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />
          </div>

          <div className="flex items-end justify-between gap-1">
            <div className="space-y-1 flex-1">
              <div className="h-1 w-full" style={{ backgroundColor: 'var(--border-strong)' }} />
              <div className="h-1 w-2/3" style={{ backgroundColor: 'var(--border)' }} />
            </div>
            <div
              className="h-3.5 w-6 shrink-0"
              style={{
                backgroundColor: isArch ? 'var(--surface-contrast)' : 'var(--brand)',
                borderRadius: isSwiss ? '0px' : isArch ? '4px' : '2px',
                boxShadow: isSwiss ? '1.5px 1.5px 0 var(--ink-strong)' : 'none',
              }}
            />
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between gap-1">
          <span className="zf-eyebrow text-[8.5px] truncate">{styleMeta.enName}</span>
          {selected && (
            <span
              className="w-3.5 h-3.5 flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--brand)',
                color: 'var(--text-on-brand, #FFFFFF)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              <Check size={9} strokeWidth={3} />
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          <span
            className="text-[12.5px] font-bold leading-snug truncate"
            style={{ color: selected ? 'var(--brand-strong)' : 'var(--text-primary)' }}
          >
            {styleMeta.name}
          </span>
          {isModern && (
            <span
              className="px-1.5 py-0.2 text-[8.5px] font-semibold rounded-full shrink-0"
              style={{
                backgroundColor: 'var(--brand)',
                color: 'var(--text-on-brand, #FFFFFF)',
              }}
            >
              推荐
            </span>
          )}
        </div>
        <div className="text-[10px] zf-num mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
          {radiusLabel}
        </div>
      </div>
    </button>
  );
};

interface PaletteSwatchCardProps {
  theme: ThemeConfig;
  selected: boolean;
  onSelect: () => void;
  fullSpan?: boolean;
}

const PaletteSwatchCard: React.FC<PaletteSwatchCardProps> = ({ theme, selected, onSelect, fullSpan }) => {
  const { preview } = theme;
  const isDark = Boolean(theme.isDark);
  const isModernTheme = theme.tone === 'modern';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`relative text-left p-2.5 transition-all duration-150 cursor-pointer ${fullSpan ? 'col-span-2' : ''}`}
      style={{
        backgroundColor: selected ? 'var(--bg-elevated)' : 'var(--bg-card)',
        border: selected
          ? `1.5px solid ${preview.brand}`
          : `var(--border-w) solid var(--border)`,
        borderRadius: 'var(--r-card)',
        boxShadow: selected ? 'var(--shadow-card)' : 'none',
      }}
    >
      {/* 现代色盘展示亮/暗玻璃界面缩略条；经典色盘展示四色矿石色带 */}
      {isModernTheme ? (
        <div
          className="w-full h-9 p-1.5 mb-2 flex items-center justify-between gap-1.5 border"
          style={{
            backgroundColor: preview.bg,
            borderColor: preview.border,
            borderRadius: '10px',
          }}
        >
          <div
            className="flex-1 h-full px-1.5 flex items-center justify-between gap-1"
            style={{
              backgroundColor: preview.card,
              border: `1px solid ${preview.border}`,
              borderRadius: '6px',
            }}
          >
            <div className="space-y-1">
              <span
                className="block h-1.5 w-8 rounded-full"
                style={{ backgroundColor: isDark ? '#E2E8F0' : '#1E293B', opacity: 0.85 }}
              />
              <span
                className="block h-1 w-5 rounded-full"
                style={{ backgroundColor: isDark ? '#94A3B8' : '#64748B', opacity: 0.6 }}
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full block" style={{ backgroundColor: preview.accent }} />
              <span className="h-3 w-5 rounded-full block" style={{ backgroundColor: preview.brand }} />
            </div>
          </div>
        </div>
      ) : (
        <div
          className="w-full h-7 flex overflow-hidden mb-2 border"
          style={{ borderColor: preview.border, borderRadius: 'var(--r-chip)' }}
        >
          <span className="flex-[1.3] h-full" style={{ backgroundColor: preview.bg }} />
          <span className="flex-1 h-full" style={{ backgroundColor: preview.soft }} />
          <span className="flex-[1.4] h-full" style={{ backgroundColor: preview.brand }} />
          <span className="flex-[0.8] h-full" style={{ backgroundColor: preview.accent }} />
        </div>
      )}

      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[13px] font-bold leading-snug truncate" style={{ color: 'var(--text-primary)' }}>
            {theme.name}
          </span>
          {isDark && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 text-[9px] font-bold rounded-full shrink-0"
              style={{
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Moon size={8.5} />
              暗色
            </span>
          )}
          {isModernTheme && !isDark && (
            <span
              className="inline-flex items-center gap-0.5 px-1.5 py-0.2 text-[9px] font-bold rounded-full shrink-0"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-strong)',
              }}
            >
              <Sun size={8.5} />
              亮色
            </span>
          )}
        </div>
        {selected && (
          <span
            className="w-4 h-4 flex items-center justify-center shrink-0"
            style={{
              backgroundColor: preview.brand,
              color: '#FFFFFF',
              borderRadius: 'var(--r-chip)',
            }}
          >
            <Check size={10} strokeWidth={3} />
          </span>
        )}
      </div>
      <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
        {theme.subtitle}
      </div>
    </button>
  );
};

export const OnboardingPage: React.FC = () => {
  const {
    themeId,
    currentTheme,
    themes,
    setThemeId,
    uiStyleId,
    currentUiStyle,
    uiStyles,
    setUiStyleId,
    profile,
    completeOnboarding,
  } = useApp();

  const [step, setStep] = useState<number>(1);
  const [persona, setPersona] = useState<CookingPersona>(profile.persona);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>(profile.spiceLevel);
  const [saltLevel, setSaltLevel] = useState<SaltLevel>(profile.saltLevel);
  const [dietGoal, setDietGoal] = useState<DietGoal>(profile.dietGoal);
  const [dislikes, setDislikes] = useState<string[]>(profile.dislikes);
  const [defaultServings, setDefaultServings] = useState<number>(profile.defaultServings);
  const [nickname, setNickname] = useState<string>(profile.nickname);

  const modernThemes = useMemo(() => themes.filter((t) => t.tone === 'modern'), [themes]);
  const warmThemes = useMemo(() => themes.filter((t) => t.tone === 'warm'), [themes]);
  const coolThemes = useMemo(() => themes.filter((t) => t.tone === 'cool'), [themes]);
  const isModernStyle = uiStyleId === 'modern';
  const selectedPersonaObj = useMemo(
    () => PERSONA_OPTIONS.find((p) => p.id === persona) ?? PERSONA_OPTIONS[0],
    [persona]
  );

  const spiceIndex = SPICE_OPTIONS.findIndex((o) => o.value === spiceLevel);

  const toggleDislike = (item: string) => {
    setDislikes((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleFinish = () => {
    completeOnboarding({
      persona,
      spiceLevel,
      saltLevel,
      dietGoal,
      dislikes,
      defaultServings,
      nickname: nickname.trim() || '掌饭小萌新',
    });
  };

  const handleSkip = () => {
    completeOnboarding({
      persona,
      spiceLevel,
      saltLevel,
      dietGoal,
      dislikes,
      defaultServings,
    });
  };

  const handleSelectStyle = (id: UiStyleId) => {
    setUiStyleId(id);
  };

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      {/* 顶部进度条与跳过 */}
      <header
        className="pt-safe px-5 pb-3 shrink-0 border-b"
        style={{
          backgroundColor: isModernStyle ? 'var(--glass-bg-strong, var(--nav-bg))' : undefined,
          backdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(170%)' : undefined,
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <span className="zf-eyebrow">ZHANGFAN KITCHEN</span>
            <span className="text-[11px] zf-num font-semibold" style={{ color: 'var(--brand-strong)' }}>
              0{step} / 0{TOTAL_STEPS}
            </span>
          </div>
          <button
            type="button"
            onClick={handleSkip}
            className="zf-btn-secondary px-2.5 py-1 text-[11px] cursor-pointer"
          >
            跳过
          </button>
        </div>

        {/* 4段极细进度线 */}
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-[2.5px] overflow-hidden"
              style={{ backgroundColor: 'var(--border)' }}
            >
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: idx <= step ? '100%' : '0%',
                  backgroundColor: 'var(--brand)',
                }}
              />
            </div>
          ))}
        </div>
      </header>

      {/* 主内容滚动区 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 py-4 pb-6">
        {/* STEP 1: 外观定制（3 种界面风格 + 4 套低饱和冷暖色盘） */}
        {step === 1 && (
          <div key="step-1" className="animate-zf-pop space-y-4">
            {/* 编辑式头卡 */}
            <div className="zf-card p-4">
              <div className="flex items-center gap-3.5">
                <ChefMascot mood="waving" size={44} />
                <div className="flex-1 min-w-0">
                  <div className="zf-eyebrow mb-0.5">APPEARANCE STUDIO</div>
                  <h1
                    className="zf-display text-[19px] font-bold leading-snug"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    定制你的厨房界面与色调
                  </h1>
                </div>
              </div>

              <div
                className="mt-3 pt-2.5 border-t flex items-center justify-between text-[11px]"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                <span className="truncate">
                  当前：<strong style={{ color: 'var(--text-primary)' }}>{currentUiStyle.name}</strong> ·{' '}
                  <strong style={{ color: 'var(--brand-strong)' }}>{currentTheme.name}</strong>
                </span>
                <span className="zf-chip px-2 py-0.5 text-[10px] font-semibold shrink-0">
                  实时生效
                </span>
              </div>
            </div>

            {/* 模块一：先选界面风格（4 套 2×2 网格） */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <LayoutGrid size={14} style={{ color: 'var(--brand)' }} />
                  <h2 className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    01 · 选择界面风格
                  </h2>
                </div>
                <span className="zf-eyebrow">{uiStyles.length} LAYOUT SYSTEMS</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {uiStyles.map((st) => (
                  <StylePreviewCard
                    key={st.id}
                    styleMeta={st}
                    selected={uiStyleId === st.id}
                    onSelect={() => handleSelectStyle(st.id)}
                  />
                ))}
              </div>

              <p
                className="text-[11px] leading-relaxed px-2.5 py-1.5 zf-surface"
                style={{ color: 'var(--text-secondary)' }}
              >
                {currentUiStyle.desc}
              </p>
            </section>

            {/* 模块二：再选主题色盘（现代亮暗 + 低饱和冷暖） */}
            <section className="space-y-2.5 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Palette size={14} style={{ color: 'var(--brand)' }} />
                  <h2 className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    02 · 选择主题色盘
                  </h2>
                </div>
                <span className="zf-eyebrow">LIGHT / DARK / CLASSIC</span>
              </div>

              {/* 现代专属亮/暗双色盘 */}
              {modernThemes.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      <Sparkles size={12} style={{ color: 'var(--brand)' }} /> 现代专属 · 晴空亮色与午夜暗色
                    </span>
                    <span className="zf-eyebrow text-[9px]">MODERN</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {modernThemes.map((t) => (
                      <PaletteSwatchCard
                        key={t.id}
                        theme={t}
                        selected={themeId === t.id}
                        onSelect={() => setThemeId(t.id)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* 暖色系 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <Sun size={12} style={{ color: 'var(--brand)' }} /> 低饱和暖调 · 纸感与器物温度
                  </span>
                  <span className="zf-eyebrow text-[9px]">WARM</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {warmThemes.map((t, idx) => (
                    <PaletteSwatchCard
                      key={t.id}
                      theme={t}
                      selected={themeId === t.id}
                      fullSpan={warmThemes.length % 2 === 1 && idx === warmThemes.length - 1}
                      onSelect={() => setThemeId(t.id)}
                    />
                  ))}
                </div>
              </div>

              {/* 冷色系 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <Snowflake size={12} style={{ color: 'var(--brand)' }} /> 低饱和冷调 · 矿石与理性专注
                  </span>
                  <span className="zf-eyebrow text-[9px]">COOL</span>
                </div>
                <div className={coolThemes.length === 1 ? 'grid grid-cols-1 gap-2.5' : 'grid grid-cols-2 gap-2.5'}>
                  {coolThemes.map((t) => (
                    <PaletteSwatchCard
                      key={t.id}
                      theme={t}
                      selected={themeId === t.id}
                      onSelect={() => setThemeId(t.id)}
                    />
                  ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* STEP 2: 你的下厨身份与场景 */}
        {step === 2 && (
          <div key="step-2" className="animate-zf-pop space-y-3.5">
            <div className="pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow mb-1">CULINARY PERSONA</div>
              <h1 className="zf-display text-[20px] font-bold" style={{ color: 'var(--text-primary)' }}>
                你的日常下厨身份
              </h1>
              <p className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                依据你的厨房场景，为你匹配步骤详略与首页灵感内容
              </p>
            </div>

            <div className="space-y-2.5">
              {PERSONA_OPTIONS.map((opt, idx) => {
                const isSelected = persona === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPersona(opt.id)}
                    className="w-full text-left p-3.5 transition-all duration-150 cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-elevated)' : 'var(--bg-card)',
                      border: isSelected
                        ? '1.5px solid var(--brand)'
                        : 'var(--border-w) solid var(--border)',
                      borderRadius: 'var(--r-card)',
                      boxShadow: isSelected ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="w-10 h-10 flex items-center justify-center shrink-0 border"
                        style={{
                          backgroundColor: isSelected ? 'var(--brand)' : 'var(--bg-soft)',
                          borderColor: isSelected ? 'var(--brand-strong)' : 'var(--border)',
                          color: isSelected ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-primary)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        {PERSONA_ICONS[opt.id]}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] zf-num font-semibold" style={{ color: 'var(--text-muted)' }}>
                              0{idx + 1}
                            </span>
                            <span className="text-[15px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {opt.label}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 shrink-0 ${
                                isSelected ? 'zf-chip-active' : 'zf-chip'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <div
                            className="w-4 h-4 flex items-center justify-center shrink-0 border"
                            style={{
                              backgroundColor: isSelected ? 'var(--brand)' : 'transparent',
                              borderColor: isSelected ? 'var(--brand)' : 'var(--border-strong)',
                              borderRadius: 'var(--r-chip)',
                              color: 'var(--text-on-brand, #FFFFFF)',
                            }}
                          >
                            {isSelected && <Check size={10} strokeWidth={3} />}
                          </div>
                        </div>

                        <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {opt.description}
                        </p>

                        <div
                          className="mt-2 pt-1.5 border-t text-[11px] leading-snug"
                          style={{
                            borderColor: 'var(--border)',
                            color: isSelected ? 'var(--brand-strong)' : 'var(--text-muted)',
                          }}
                        >
                          痛点共鸣 · {opt.painPoint}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 3: 个性化口味偏好 */}
        {step === 3 && (
          <div key="step-3" className="animate-zf-pop space-y-4">
            <div className="pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow mb-1">TASTE PROFILE</div>
              <h1 className="zf-display text-[20px] font-bold" style={{ color: 'var(--text-primary)' }}>
                设定口味与用餐档案
              </h1>
              <p className="text-[12px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                后续食谱推荐、避忌提示与食材用量将自动按此档案适配
              </p>
            </div>

            {/* 辣度 */}
            <section className="zf-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Flame size={15} style={{ color: 'var(--brand)' }} />
                  <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    辣度偏好
                  </span>
                </div>
                <span className="zf-chip px-2 py-0.5 text-[11px] font-semibold zf-num">
                  {SPICE_OPTIONS[spiceIndex]?.level} · {spiceLevel}（{SPICE_OPTIONS[spiceIndex]?.hint}）
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={SPICE_OPTIONS.length - 1}
                step={1}
                value={spiceIndex >= 0 ? spiceIndex : 1}
                onChange={(e) => setSpiceLevel(SPICE_OPTIONS[Number(e.target.value)].value)}
                className="w-full accent-[var(--brand)] cursor-pointer"
                aria-label="选择辣度"
              />

              <div className="grid grid-cols-5 gap-1.5">
                {SPICE_OPTIONS.map((opt) => {
                  const active = spiceLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSpiceLevel(opt.value)}
                      className={`py-1.5 text-[12px] font-semibold justify-center cursor-pointer ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {opt.value}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 咸淡偏好 */}
            <section className="zf-card p-4 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Utensils size={14} style={{ color: 'var(--brand)' }} />
                <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  咸淡口味
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SALT_OPTIONS.map((opt) => {
                  const active = saltLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSaltLevel(opt.value)}
                      className="p-2.5 text-left transition-all cursor-pointer border"
                      style={{
                        backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                        borderColor: active ? 'var(--brand)' : 'var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      <div
                        className="text-[13px] font-bold"
                        style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                      >
                        {opt.value}
                      </div>
                      <div className="text-[10px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 饮食目标 */}
            <section className="zf-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  近期饮食目标
                </span>
                <span className="zf-eyebrow">DIET GOAL</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DIET_GOAL_OPTIONS.map((opt) => {
                  const active = dietGoal === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDietGoal(opt.value)}
                      className="p-2.5 text-left transition-all cursor-pointer border"
                      style={{
                        backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                        borderColor: active ? 'var(--brand)' : 'var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      <div className="zf-eyebrow text-[8.5px]">{opt.code}</div>
                      <div
                        className="text-[13px] font-bold mt-0.5"
                        style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                      >
                        {opt.value}
                      </div>
                      <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 忌口与用餐人数 */}
            <section className="zf-card p-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    常见忌口（多选）
                  </span>
                  <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                    已选 {dislikes.length} 项
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DISLIKE_OPTIONS.map((item) => {
                    const active = dislikes.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleDislike(item)}
                        className={`px-2.5 py-1 text-[12px] font-medium cursor-pointer ${
                          active ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {active ? `× 避开${item}` : item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-2">
                  <Users size={15} style={{ color: 'var(--brand)' }} />
                  <div>
                    <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      默认用餐人数
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      食谱瓷勺与克重自动按份数换算
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDefaultServings((v) => Math.max(1, v - 1))}
                    disabled={defaultServings <= 1}
                    className="zf-btn-secondary w-8 h-8 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="减少人数"
                  >
                    <Minus size={14} />
                  </button>
                  <span
                    className="w-11 text-center text-[14px] font-bold zf-num"
                    style={{ color: 'var(--brand-strong)' }}
                  >
                    {defaultServings} 人
                  </span>
                  <button
                    type="button"
                    onClick={() => setDefaultServings((v) => Math.min(6, v + 1))}
                    disabled={defaultServings >= 6}
                    className="zf-btn-secondary w-8 h-8 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="增加人数"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* STEP 4: 专属厨房生成完成页 */}
        {step === 4 && (
          <div key="step-4" className="animate-zf-pop space-y-4">
            <div className="zf-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="zf-eyebrow mb-1">KITCHEN READY · ARCHIVE</div>
                  <h1 className="zf-display text-[21px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                    {nickname.trim() || '掌饭小萌新'} 的专属厨房
                  </h1>
                  <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    视觉格调、色盘与口味档案均已同步就绪，随时可在首页或个人抽屉中自由切换。
                  </p>
                </div>
                <ChefMascot mood="cheer" size={48} />
              </div>

              {/* 昵称输入框 */}
              <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <label className="zf-eyebrow block mb-1.5">NICKNAME · 厨房称呼</label>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={14}
                  placeholder="输入你的厨房昵称"
                  className="zf-input w-full px-3 py-2 text-[13px] font-medium"
                />
              </div>
            </div>

            {/* 细线结构化档案总览 */}
            <div className="zf-card overflow-hidden">
              <div
                className="px-4 py-2.5 border-b flex items-center justify-between"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-soft)' }}
              >
                <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  定制档案摘要
                </span>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-[11px] font-semibold cursor-pointer"
                  style={{ color: 'var(--brand)' }}
                >
                  返回重调
                </button>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y" style={{ borderColor: 'var(--border)' }}>
                <div className="p-3.5" style={{ borderColor: 'var(--border)' }}>
                  <div className="zf-eyebrow">INTERFACE STYLE</div>
                  <div className="text-[13px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                    {currentUiStyle.name}
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {currentUiStyle.enName}
                  </div>
                </div>

                <div className="p-3.5" style={{ borderColor: 'var(--border)' }}>
                  <div className="zf-eyebrow">COLOR PALETTE</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span
                      className="w-3 h-3 shrink-0"
                      style={{
                        backgroundColor: currentTheme.preview.brand,
                        borderRadius: 'var(--r-chip)',
                      }}
                    />
                    <span className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {currentTheme.name}
                    </span>
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {currentTheme.toneLabel}
                  </div>
                </div>

                <div className="p-3.5" style={{ borderColor: 'var(--border)' }}>
                  <div className="zf-eyebrow">PERSONA</div>
                  <div className="text-[13px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                    {selectedPersonaObj.label}
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--brand-strong)' }}>
                    {selectedPersonaObj.badge}
                  </div>
                </div>

                <div className="p-3.5" style={{ borderColor: 'var(--border)' }}>
                  <div className="zf-eyebrow">SERVINGS & GOAL</div>
                  <div className="text-[13px] font-bold mt-1 zf-num" style={{ color: 'var(--text-primary)' }}>
                    {defaultServings} 人份 · {dietGoal}
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {spiceLevel} / {saltLevel}
                  </div>
                </div>
              </div>

              <div
                className="px-4 py-2.5 border-t text-[11px] flex items-center justify-between gap-2"
                style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
              >
                <span className="shrink-0 font-semibold">避开忌口</span>
                <span className="truncate">
                  {dislikes.length > 0 ? dislikes.join(' / ') : '不挑食，全部接受'}
                </span>
              </div>
            </div>

            {/* 3 项核心体验清单 */}
            <div className="zf-card p-4 space-y-2.5">
              <div className="zf-eyebrow">ACTIVATED FEATURES</div>
              {[
                { no: '01', text: '瓷勺与盐勺定量自动换算，告别“少许盐、适量油”' },
                { no: '02', text: '今日心情与健身一日食谱双模式，快速解决吃什么' },
                { no: '03', text: '冰箱临期食材预警与趣味配菜台，零浪费下厨' },
              ].map((item) => (
                <div key={item.no} className="flex items-start gap-2.5 text-[12px]" style={{ color: 'var(--text-primary)' }}>
                  <span className="zf-num text-[11px] font-bold shrink-0 mt-0.5" style={{ color: 'var(--brand)' }}>
                    {item.no}
                  </span>
                  <span className="leading-snug">{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 底部操作栏 */}
      <footer
        className="px-5 pt-3 pb-safe shrink-0 border-t flex items-center gap-3"
        style={{
          backgroundColor: isModernStyle ? 'var(--glass-bg-strong, var(--nav-bg))' : 'var(--nav-bg)',
          backdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(170%)' : undefined,
          borderColor: 'var(--border)',
        }}
      >
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="zf-btn-secondary h-11 px-4 text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={15} />
            上一步
          </button>
        ) : (
          <div className="text-[11px] leading-tight pr-1" style={{ color: 'var(--text-muted)' }}>
            <span className="zf-num font-semibold" style={{ color: 'var(--text-primary)' }}>{uiStyles.length}</span> 格调 ×{' '}
            <span className="zf-num font-semibold" style={{ color: 'var(--text-primary)' }}>{themes.length}</span> 色盘
            <br />
            点选即刻切换
          </div>
        )}

        {step < TOTAL_STEPS ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
            className="zf-btn-primary flex-1 h-11 text-[14px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            下一步
            <ArrowRight size={15} />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            className="zf-btn-primary flex-1 h-11 text-[14px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            开启掌饭小厨
            <ArrowRight size={15} />
          </button>
        )}
      </footer>
    </div>
  );
};

export default OnboardingPage;
