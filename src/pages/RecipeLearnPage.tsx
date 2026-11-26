import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Heart,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Star,
  Timer,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChefMascot, FoodArt } from '../components/FoodArt';
import type { RecipeIngredient } from '../types';

export interface RecipeLearnPageProps {
  recipeId: string;
  initialServings?: number;
}

/**
 * 将数值转换为新手最易懂的日常中文度量（解决“少许盐是新手的墙”）
 */
function formatFriendlyAmount(value: number, friendlyUnit: string): string {
  if (value <= 0.2) return `一小撮`;
  if (Math.abs(value - 0.25) < 0.08) return `约 1/4 ${friendlyUnit}`;
  if (Math.abs(value - 0.33) < 0.07) return `约 1/3 ${friendlyUnit}`;
  if (Math.abs(value - 0.5) < 0.08) return `约半${friendlyUnit}`;
  if (Math.abs(value - 0.75) < 0.08) return `约 3/4 ${friendlyUnit}`;
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded} ${friendlyUnit}`;
  }
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  if (Math.abs(frac - 0.5) < 0.1 && whole >= 1) {
    return `${whole} 个半${friendlyUnit === '个' ? '' : friendlyUnit}`;
  }
  return `约 ${rounded} ${friendlyUnit}`;
}

function formatStandardAmount(value: number, unit: string): string {
  const rounded = value < 10 ? Math.round(value * 10) / 10 : Math.round(value);
  return `${rounded}${unit}`;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RecipeLearnPage: React.FC<RecipeLearnPageProps> = ({ recipeId, initialServings }) => {
  const {
    profile,
    recipes,
    fridgeItems,
    badges,
    getRecipeById,
    recordRecipeView,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    addCheckIn,
    goBack,
    navigate,
    switchTab,
    showToast,
  } = useApp();

  const recipe = getRecipeById(recipeId) ?? recipes[0];

  const [servings, setServings] = useState<number>(() =>
    Math.min(6, Math.max(1, initialServings ?? profile.defaultServings ?? recipe.baseServings))
  );
  const [mode, setMode] = useState<'novice' | 'advanced'>(() =>
    profile.persona === 'homecook' ? 'advanced' : 'novice'
  );

  // 视频/动画封面模拟播放
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(18);

  // 已勾选完成的步骤
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  // 免触屏语音引导模式
  const [voiceGuideOpen, setVoiceGuideOpen] = useState(false);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceCaption, setVoiceCaption] = useState('');

  // 步骤倒计时器
  const [timerSec, setTimerSec] = useState<number>(recipe.steps[0]?.durationSec ?? 60);
  const [timerRunning, setTimerRunning] = useState(false);

  // 完成贺卡弹窗 + 防重复打卡
  const [showCheerModal, setShowCheerModal] = useState(false);
  const checkedInRef = useRef(false);

  // 记录浏览历史
  useEffect(() => {
    if (recipe?.id) {
      recordRecipeView(recipe.id);
    }
  }, [recipe?.id, recordRecipeView]);

  // 退出页面停止语音
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // 忽略
        }
      }
    };
  }, []);

  // 封面预览模拟进度
  useEffect(() => {
    if (!isPlayingPreview) return undefined;
    const id = window.setInterval(() => {
      setPreviewProgress((p) => (p >= 100 ? 0 : p + 4));
    }, 350);
    return () => window.clearInterval(id);
  }, [isPlayingPreview]);

  // 步骤倒计时器运转
  useEffect(() => {
    if (!timerRunning) return undefined;
    if (timerSec <= 0) {
      setTimerRunning(false);
      showToast('本步倒计时结束，可以进入下一步', 'success');
      return undefined;
    }
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          showToast('本步倒计时结束，可以进入下一步', 'success');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerSec, showToast]);

  const liked = isLiked('recipes', recipe.id);
  const faved = isFavorited('recipes', recipe.id);

  const scaleFactor = servings / Math.max(1, recipe.baseServings);

  const mainIngredients = useMemo(
    () => recipe.ingredients.filter((i) => !i.isSeasoning),
    [recipe.ingredients]
  );
  const seasoningIngredients = useMemo(
    () => recipe.ingredients.filter((i) => i.isSeasoning),
    [recipe.ingredients]
  );

  const isInFridge = (name: string) =>
    fridgeItems.some((f) => f.name.includes(name) || name.includes(f.name));

  const currentStep = recipe.steps[currentStepIdx] ?? recipe.steps[0];

  const stopSpeech = () => {
    setIsSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 忽略
      }
    }
  };

  const speakStep = (stepIndex: number) => {
    const step = recipe.steps[stepIndex];
    if (!step) return;
    const bodyText = mode === 'novice' ? step.detail : step.brief;
    const warnText = step.warning ? `请注意安全：${step.warning}` : '';
    const fullText = `第 ${step.stepNumber} 步，${step.title}。${bodyText}${warnText}`;

    setVoiceCaption(fullText);

    if (typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(fullText);
        utter.lang = 'zh-CN';
        utter.rate = 0.98;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => {
          setIsSpeaking(false);
          showToast('当前环境语音播报受限，已展开大字引导字幕', 'info');
        };
        setIsSpeaking(true);
        window.speechSynthesis.speak(utter);
        return;
      } catch {
        // 降级字幕
      }
    }
    setIsSpeaking(false);
    showToast('已开启大字免触屏语音字幕引导', 'info');
  };

  const openVoiceGuideAt = (idx: number) => {
    const safeIdx = Math.min(recipe.steps.length - 1, Math.max(0, idx));
    setCurrentStepIdx(safeIdx);
    setTimerRunning(false);
    setTimerSec(recipe.steps[safeIdx]?.durationSec ?? 60);
    setVoiceGuideOpen(true);
    speakStep(safeIdx);
  };

  const handleGoStep = (nextIdx: number) => {
    stopSpeech();
    setTimerRunning(false);
    const safeIdx = Math.min(recipe.steps.length - 1, Math.max(0, nextIdx));
    setCurrentStepIdx(safeIdx);
    setTimerSec(recipe.steps[safeIdx]?.durationSec ?? 60);
    setVoiceCaption('');
  };

  const handleFinishDish = () => {
    stopSpeech();
    setTimerRunning(false);
    setVoiceGuideOpen(false);
    setCompletedSteps(recipe.steps.map((s) => s.stepNumber));

    if (!checkedInRef.current) {
      checkedInRef.current = true;
      addCheckIn({
        recipeId: recipe.id,
        recipeName: recipe.name,
        art: recipe.art,
        note: `按 ${servings} 人份完成「${recipe.name}」，掌握精准火候与调味比例。`,
        moodEmoji: '✦',
      });
    }
    setShowCheerModal(true);
  };

  const handleShare = () => {
    const shareText = `我在「掌饭小厨」学做【${recipe.name}】（${servings}人份 · ${recipe.cookTime}分钟），告别“少许盐”精准好上手。`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    showToast('已复制食谱分享口令，快发给饭搭子吧', 'success');
  };

  const renderIngredientRow = (ing: RecipeIngredient) => {
    const scaledFriendly = ing.friendlyPerBase * scaleFactor;
    const scaledStd = ing.baseAmount * scaleFactor;
    const friendlyText = formatFriendlyAmount(scaledFriendly, ing.friendlyUnit);
    const stdText = formatStandardAmount(scaledStd, ing.unit);
    const hasInFridge = !ing.isSeasoning && isInFridge(ing.name);

    return (
      <div
        key={ing.name}
        className="flex items-center justify-between gap-2 py-2 border-b last:border-b-0"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {ing.name}
            </span>
            {hasInFridge && (
              <span
                className="text-[9px] font-semibold px-1.5 py-0.5"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  color: 'var(--success)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                在库
              </span>
            )}
          </div>
          {ing.note && (
            <p className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {ing.note}
            </p>
          )}
        </div>

        <div className="zf-num text-right shrink-0">
          <div className="text-xs font-bold" style={{ color: 'var(--brand-strong)' }}>
            {friendlyText}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            约 {stdText}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 3-3 更新稿顶栏：< 返回 + 标题 + 点赞 / 收藏 / 分享 */}
      <header
        className="shrink-0 pt-safe px-3.5 pb-2.5 border-b flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={goBack}
          aria-label="返回"
          className="zf-btn-secondary w-8 h-8 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <h1 className="zf-display flex-1 text-sm font-bold text-center truncate" style={{ color: 'var(--text-primary)' }}>
          {recipe.name}
        </h1>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="点赞食谱"
            onClick={() => toggleLike('recipes', recipe.id)}
            className="w-8 h-8 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: liked ? 'var(--danger-soft)' : 'var(--bg-soft)',
              color: liked ? 'var(--danger)' : 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            aria-label="收藏食谱"
            onClick={() => toggleFavorite('recipes', recipe.id)}
            className="w-8 h-8 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: faved ? 'var(--accent-soft)' : 'var(--bg-soft)',
              color: faved ? 'var(--accent)' : 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <Star className="w-3.5 h-3.5" fill={faved ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            aria-label="分享食谱"
            onClick={handleShare}
            className="w-8 h-8 flex items-center justify-center cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 主滚动内容 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-28 space-y-4 no-scrollbar">
        {/* 杂志封面预览卡 */}
        <section className="zf-card overflow-hidden">
          <div className="relative">
            <FoodArt kind={recipe.art} className="w-full h-44" rounded="rounded-none" showSteam={isPlayingPreview} />

            <button
              type="button"
              onClick={() => setIsPlayingPreview((v) => !v)}
              aria-label={isPlayingPreview ? '暂停视频预览' : '播放视频预览'}
              className="absolute inset-0 flex items-center justify-center cursor-pointer"
            >
              <span
                className="w-11 h-11 flex items-center justify-center transition-colors"
                style={{
                  backgroundColor: isPlayingPreview ? 'var(--surface-contrast)' : 'var(--bg-card)',
                  color: isPlayingPreview ? 'var(--surface-contrast-text)' : 'var(--brand)',
                  border: 'var(--border-w) solid var(--border-strong)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                {isPlayingPreview ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </span>
            </button>

            <span
              className="absolute top-2.5 left-2.5 px-2 py-1 text-[10px] font-semibold tracking-wider"
              style={{
                backgroundColor: 'var(--bg-card)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {isPlayingPreview ? 'PREVIEW PLAYING' : '30S 精华跟学预览'}
            </span>

            <div className="absolute bottom-0 inset-x-0 h-[3px]" style={{ backgroundColor: 'var(--border)' }}>
              <div
                className="h-full transition-all duration-300"
                style={{ width: `${previewProgress}%`, backgroundColor: 'var(--brand)' }}
              />
            </div>
          </div>

          {/* 杂志批注：小厨秘诀 */}
          <div
            className="px-3.5 py-2.5 border-t"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
          >
            <div
              className="pl-2.5 text-xs leading-relaxed"
              style={{ borderLeft: '2px solid var(--brand)', color: 'var(--text-secondary)' }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>小厨秘诀 · </strong>
              {recipe.chefTip}
            </div>
          </div>
        </section>

        {/* 细线三栏元数据 + 人数换算器 */}
        <section className="zf-card overflow-hidden">
          <div className="grid grid-cols-3 divide-x border-b" style={{ borderColor: 'var(--border)' }}>
            <div className="p-2.5 text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow">TIME</div>
              <div className="zf-num text-xs font-bold mt-1 inline-flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                <Clock className="w-3 h-3" style={{ color: 'var(--brand)' }} /> {recipe.cookTime} 分钟
              </div>
            </div>
            <div className="p-2.5 text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow">METHOD</div>
              <div className="text-xs font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {recipe.difficulty} · {recipe.cookMethod}
              </div>
            </div>
            <div className="p-2.5 text-center" style={{ borderColor: 'var(--border)' }}>
              <div className="zf-eyebrow">ENERGY</div>
              <div className="zf-num text-xs font-bold mt-1 inline-flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                <Flame className="w-3 h-3" style={{ color: 'var(--brand)' }} /> {recipe.calories} kcal
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between px-3.5 py-2.5" style={{ backgroundColor: 'var(--bg-page)' }}>
            <div className="flex items-center gap-2 min-w-0">
              <Users className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
              <div className="min-w-0">
                <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  用餐人数（实时动态换算）
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  已将“少许 / 适量”转化为直观瓷勺度量
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="减少人数"
                onClick={() => setServings((s) => Math.max(1, s - 1))}
                className="zf-btn-secondary w-7 h-7 flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="zf-num text-sm font-bold min-w-[34px] text-center" style={{ color: 'var(--brand-strong)' }}>
                {servings}人
              </span>
              <button
                type="button"
                aria-label="增加人数"
                onClick={() => setServings((s) => Math.min(6, s + 1))}
                className="zf-btn-secondary w-7 h-7 flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* 用料清单：细线表格排布 */}
        <section className="zf-card p-3.5 space-y-3">
          <div className="flex items-end justify-between pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow">MEASUREMENT GUIDE</div>
              <h2 className="zf-display zf-num text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                用料清单 · {servings} 人份
              </h2>
            </div>
            <span
              className="text-[10px] font-semibold px-2 py-0.5"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-strong)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              告别“少许盐”
            </span>
          </div>

          <div>
            <div className="zf-eyebrow mb-1">MAIN INGREDIENTS · 主料</div>
            <div>{mainIngredients.map(renderIngredientRow)}</div>
          </div>

          {seasoningIngredients.length > 0 && (
            <div className="pt-1">
              <div className="zf-eyebrow mb-1">SEASONINGS · 瓷勺精准调味</div>
              <div>{seasoningIngredients.map(renderIngredientRow)}</div>
            </div>
          )}
        </section>

        {/* 分步跟做：编辑感两位编号 01 / 02 + 新手/进阶模式切换 */}
        <section className="space-y-2.5">
          <div className="flex items-end justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow">STEP BY STEP</div>
              <h2 className="zf-display zf-num text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                分步教学 · 共 {recipe.steps.length} 步
              </h2>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMode('novice')}
                className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  mode === 'novice' ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                新手模式
              </button>
              <button
                type="button"
                onClick={() => setMode('advanced')}
                className={`px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  mode === 'advanced' ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                进阶模式
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            {recipe.steps.map((step, idx) => {
              const done = completedSteps.includes(step.stepNumber);
              const stepCode = String(step.stepNumber).padStart(2, '0');
              return (
                <div
                  key={step.stepNumber}
                  className="zf-card p-3.5 space-y-2.5"
                  style={done ? { borderColor: 'var(--success)' } : undefined}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span
                        className="zf-num text-base font-bold leading-none shrink-0"
                        style={{ color: done ? 'var(--success)' : 'var(--brand)' }}
                      >
                        {stepCode}
                      </span>
                      <h3 className="zf-display text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                        {step.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {step.durationSec && (
                        <span
                          className="zf-num text-[10px] font-medium px-1.5 py-0.5"
                          style={{
                            backgroundColor: 'var(--bg-soft)',
                            color: 'var(--text-secondary)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {Math.max(1, Math.round(step.durationSec / 60))}m
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openVoiceGuideAt(idx)}
                        aria-label={`朗读第${step.stepNumber}步`}
                        className="w-7 h-7 flex items-center justify-center cursor-pointer"
                        style={{
                          backgroundColor: 'var(--brand-soft)',
                          color: 'var(--brand-strong)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {mode === 'novice' ? step.detail : step.brief}
                  </p>

                  {/* 新手模式：左缘 3px 醒目风险步骤提醒 */}
                  {mode === 'novice' && step.warning && (
                    <div
                      className="px-3 py-2 flex items-start gap-2"
                      style={{
                        backgroundColor: 'var(--danger-soft)',
                        border: '1px solid var(--danger)',
                        borderLeftWidth: '3px',
                        borderRadius: 'var(--r-chip)',
                        color: 'var(--danger)',
                      }}
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-relaxed">
                        <strong>风险步骤提醒：</strong>
                        {step.warning}
                      </div>
                    </div>
                  )}

                  {mode === 'novice' && step.tip && (
                    <div
                      className="px-3 py-2 text-[11px]"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        borderLeft: '2px solid var(--accent)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <strong style={{ color: 'var(--text-primary)' }}>贴士：</strong>
                      {step.tip}
                    </div>
                  )}

                  <div className="flex justify-end pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={() =>
                        setCompletedSteps((prev) =>
                          prev.includes(step.stepNumber)
                            ? prev.filter((n) => n !== step.stepNumber)
                            : [...prev, step.stepNumber]
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                      style={{ color: done ? 'var(--success)' : 'var(--text-muted)' }}
                    >
                      {done ? <Check className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                      {done ? '已完成本步' : '标记完成'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 底部主按钮：开启免触屏语音引导（留出右侧 FloatingChef 安全区） */}
      <div
        className="shrink-0 pl-4 pr-28 py-3 border-t pb-safe flex items-center gap-2.5"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => openVoiceGuideAt(0)}
          className="zf-btn-primary flex-1 py-3 px-4 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
          <span>开始学习 · 语音引导</span>
        </button>
      </div>

      {/* 免触屏语音引导全屏聚焦模式 */}
      {voiceGuideOpen && currentStep && (
        <div
          className="absolute inset-0 z-50 flex flex-col animate-zf-fade"
          style={{ backgroundColor: 'var(--bg-page)' }}
        >
          {/* 顶栏 */}
          <div
            className="shrink-0 pt-safe px-4 pb-3 border-b flex items-center justify-between"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
          >
            <div>
              <div className="zf-eyebrow zf-num">
                VOICE GUIDE · STEP {String(currentStepIdx + 1).padStart(2, '0')} / {String(recipe.steps.length).padStart(2, '0')}
              </div>
              <h2 className="zf-display text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {recipe.name}（{servings}人份）
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setTimerRunning(false);
                setVoiceGuideOpen(false);
              }}
              aria-label="退出语音引导"
              className="zf-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 细线进度条 */}
          <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--bg-soft)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${((currentStepIdx + 1) / recipe.steps.length) * 100}%`,
                backgroundColor: 'var(--brand)',
              }}
            />
          </div>

          {/* 大字号步骤内容 + 倒计时器 */}
          <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col justify-between gap-4 no-scrollbar">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <ChefMascot mood={isSpeaking ? 'cheer' : 'happy'} size={42} />
                <div
                  className="flex-1 px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--r-btn)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {isSpeaking
                    ? '小厨正在朗读本步操作，专注看锅无需触碰屏幕。'
                    : voiceCaption
                      ? '已开启大字语音字幕，随时可点击下方大按钮重听。'
                      : '双手沾水沾油时，可直接用指节轻触下方大号控制键。'}
                </div>
              </div>

              <div className="zf-card p-5 space-y-3">
                <div className="zf-num text-xs font-bold" style={{ color: 'var(--brand)' }}>
                  STEP {String(currentStep.stepNumber).padStart(2, '0')}
                </div>
                <h3 className="zf-display text-lg font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {currentStep.title}
                </h3>
                <p className="text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {mode === 'novice' ? currentStep.detail : currentStep.brief}
                </p>

                {currentStep.warning && (
                  <div
                    className="p-3 flex items-start gap-2"
                    style={{
                      backgroundColor: 'var(--danger-soft)',
                      border: '1px solid var(--danger)',
                      borderLeftWidth: '3px',
                      borderRadius: 'var(--r-chip)',
                      color: 'var(--danger)',
                    }}
                  >
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="text-xs font-bold leading-relaxed">
                      风险步骤提醒：{currentStep.warning}
                    </div>
                  </div>
                )}
              </div>

              {/* 简易步骤倒计时器 */}
              <div className="zf-card p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-10 h-10 flex items-center justify-center"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      color: 'var(--brand)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <Timer className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="zf-eyebrow">STEP TIMER</div>
                    <div
                      className="zf-num text-xl font-bold leading-tight mt-0.5"
                      style={{ color: timerSec === 0 ? 'var(--success)' : 'var(--text-primary)' }}
                    >
                      {formatTimer(timerSec)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTimerSec(currentStep.durationSec ?? 60);
                    }}
                    aria-label="重置计时"
                    className="zf-btn-secondary w-10 h-10 flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className={`px-4 h-10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      timerRunning ? 'zf-btn-secondary' : 'zf-btn-primary'
                    }`}
                    style={
                      timerRunning
                        ? { backgroundColor: 'var(--danger-soft)', color: 'var(--danger)', borderColor: 'var(--danger)' }
                        : undefined
                    }
                  >
                    {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    {timerRunning ? '暂停' : '开始计时'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 超大号免触屏交互底栏 */}
          <div
            className="shrink-0 p-4 pb-safe border-t space-y-2.5"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
          >
            <button
              type="button"
              onClick={() => (isSpeaking ? stopSpeech() : speakStep(currentStepIdx))}
              className="zf-btn-secondary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: isSpeaking ? 'var(--accent-soft)' : 'var(--brand-soft)',
                borderColor: 'var(--brand)',
                color: 'var(--brand-strong)',
              }}
            >
              {isSpeaking ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              {isSpeaking ? '停止朗读' : '朗读本步'}
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={currentStepIdx === 0}
                onClick={() => handleGoStep(currentStepIdx - 1)}
                className="zf-btn-secondary py-4 text-sm font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-5 h-5" />
                上一步
              </button>

              {currentStepIdx < recipe.steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleGoStep(currentStepIdx + 1)}
                  className="zf-btn-primary py-4 text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  下一步
                  <ChevronRight className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishDish}
                  className="zf-btn-primary py-4 text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  完成这道菜
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 完成最后一步：小厨 AI 鼓励贺卡弹窗（缓解做饭孤独感 + 自动打卡与勋章推进） */}
      {showCheerModal && (
        <div
          className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.56)' }}
          onClick={() => setShowCheerModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[360px] p-5 text-center space-y-4 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-col items-center gap-2">
              <ChefMascot mood="cheer" size={56} />
              <div className="zf-eyebrow">COOKING COMPLETED</div>
              <span
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  color: 'var(--success)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                已自动保存至「我的-打卡」
              </span>
            </div>

            <div className="space-y-1.5">
              <h3 className="zf-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {recipe.name} · 顺利出锅
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                无论是独自享用还是与家人同桌，认真为自己准备一顿热乎饭的时刻都很值得珍藏。小厨一直陪着你，趁热享用吧。
              </p>
            </div>

            {/* 勋章进度细线表 */}
            <div
              className="p-3 text-left space-y-2"
              style={{
                backgroundColor: 'var(--bg-page)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold pb-1.5 border-b" style={{ color: 'var(--brand-strong)', borderColor: 'var(--border)' }}>
                <Award className="w-4 h-4" />
                大厨勋章进度更新
              </div>
              <div className="space-y-1.5">
                {badges.slice(0, 3).map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-[11px]">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {b.emoji} {b.title}
                    </span>
                    <span
                      className="zf-num font-semibold px-2 py-0.5"
                      style={
                        b.unlocked
                          ? {
                              backgroundColor: 'var(--success-soft)',
                              color: 'var(--success)',
                              borderRadius: 'var(--r-chip)',
                            }
                          : {
                              backgroundColor: 'var(--bg-soft)',
                              color: 'var(--brand-strong)',
                              borderRadius: 'var(--r-chip)',
                            }
                      }
                    >
                      {b.unlocked ? '已解锁' : `${b.progress}/${b.target}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowCheerModal(false);
                  switchTab('community');
                }}
                className="zf-btn-primary w-full py-2.5 text-xs font-semibold cursor-pointer"
              >
                去社区记录今日成品
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCheerModal(false);
                    navigate({
                      name: 'assistant',
                      initialPrompt: `我刚做完了${recipe.name}，快夸夸我并推荐下一道适合我的菜！`,
                    });
                  }}
                  className="zf-btn-secondary py-2 text-xs font-semibold cursor-pointer"
                >
                  找小厨聊两句
                </button>
                <button
                  type="button"
                  onClick={() => setShowCheerModal(false)}
                  className="zf-btn-secondary py-2 text-xs font-semibold cursor-pointer"
                >
                  留在本页
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecipeLearnPage;
