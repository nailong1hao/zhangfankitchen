import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Hand,
  Heart,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Star,
  Timer,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChefMascot } from '../components/FoodArt';
import { MeasureVisual } from '../components/kitchen/MeasureVisual';
import { CookingVideoStage } from '../components/gesture/CookingVideoStage';
import { getFallbackVideosForRecipe } from '../data/videoCatalog';
import type { HandGestureKind } from '../services/handGestureEngine';
import type { RecipeIngredient } from '../types';

export interface RecipeLearnPageProps {
  recipeId: string;
  initialServings?: number;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * 将数值转换为新手最易懂的日常中文度量（解决“少许盐 / 60ml / 160g 看不懂”）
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
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RecipeLearnPage: React.FC<RecipeLearnPageProps> = ({ recipeId, initialServings }) => {
  const {
    uiStyleId,
    profile,
    recipes,
    fridgeItems,
    badges,
    isLandscapeMode,
    setIsLandscapeMode,
    gestureEnabled,
    setGestureEnabled,
    setGestureMode,
    reportGestureFeedback,
    getRecipeById,
    getVideosForRecipe,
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

  const isModern = uiStyleId === 'modern';
  const recipe = getRecipeById(recipeId) ?? recipes[0];

  const [servings, setServings] = useState<number>(() =>
    Math.min(6, Math.max(1, initialServings ?? profile.defaultServings ?? recipe.baseServings))
  );

  // 自动标记完成的步骤（不再由人工手动勾选，改为倒计时归零或视频/手势/语音推进自动记录）
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);

  // 免触屏语音引导大字浮层
  const [voiceGuideOpen, setVoiceGuideOpen] = useState(false);
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceCaption, setVoiceCaption] = useState('');

  // 步骤倒计时器（归零自动标记完成并语音播报推进）
  const [timerSec, setTimerSec] = useState<number>(recipe.steps[0]?.durationSec ?? 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerZeroSeq, setTimerZeroSeq] = useState(0);

  // 语音指令识别（Web Speech API：开始计时 / 暂停计时 / 下一步 / 上一步 / 重播）
  const [voiceCmdListening, setVoiceCmdListening] = useState(false);
  const [lastVoiceTranscript, setLastVoiceTranscript] = useState('');
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const autoAdvanceTimerRef = useRef<number | null>(null);

  // 完成贺卡弹窗 + 防重复打卡
  const [showCheerModal, setShowCheerModal] = useState(false);
  const checkedInRef = useRef(false);

  const currentStep = recipe.steps[currentStepIdx] ?? recipe.steps[0];
  const liked = isLiked('recipes', recipe.id);
  const faved = isFavorited('recipes', recipe.id);
  const scaleFactor = servings / Math.max(1, recipe.baseServings);

  const recipeVideos = useMemo(() => {
    const dbVideos = getVideosForRecipe(recipe.id);
    const fallbackVideos = getFallbackVideosForRecipe(recipe.id, recipe.cookMethod);
    const merged = [...dbVideos];
    const seenUrls = new Set(dbVideos.map((v) => `${v.kind}:${v.url}`));
    for (const item of fallbackVideos) {
      const key = `${item.kind}:${item.url}`;
      if (!seenUrls.has(key)) {
        seenUrls.add(key);
        merged.push(item);
      }
    }
    return merged;
  }, [getVideosForRecipe, recipe.id, recipe.cookMethod]);

  const mainIngredients = useMemo(
    () => recipe.ingredients.filter((i) => !i.isSeasoning),
    [recipe.ingredients]
  );
  const seasoningIngredients = useMemo(
    () => recipe.ingredients.filter((i) => i.isSeasoning),
    [recipe.ingredients]
  );

  const isInFridge = useCallback(
    (name: string) => fridgeItems.some((f) => f.name.includes(name) || name.includes(f.name)),
    [fridgeItems]
  );

  // 进入烹饪跟做页切至 cooking 手势模式；离开时必须恢复 global 并退出横屏
  useEffect(() => {
    setGestureMode('cooking');
    return () => {
      setGestureMode('global');
      setIsLandscapeMode(false);
    };
  }, [setGestureMode, setIsLandscapeMode]);

  // 切换食谱时重置步骤与计时状态
  useEffect(() => {
    if (recipe?.id) {
      recordRecipeView(recipe.id);
      setCurrentStepIdx(0);
      setCompletedSteps([]);
      setTimerRunning(false);
      setTimerSec(recipe.steps[0]?.durationSec ?? 60);
      checkedInRef.current = false;
    }
  }, [recipe?.id, recipe?.steps, recordRecipeView]);

  // 卸载清理：语音合成、语音识别与自动推进定时器
  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // 忽略
        }
        recognitionRef.current = null;
      }
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // 忽略
        }
      }
    };
  }, []);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const markStepCompleted = useCallback((stepNumber: number) => {
    setCompletedSteps((prev) => (prev.includes(stepNumber) ? prev : [...prev, stepNumber]));
  }, []);

  const stopSpeech = useCallback(() => {
    setIsSpeaking(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // 忽略
      }
    }
  }, []);

  const speakUtterance = useCallback((text: string) => {
    setVoiceCaption(text);
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'zh-CN';
        utter.rate = 0.98;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        setIsSpeaking(true);
        window.speechSynthesis.speak(utter);
        return true;
      } catch {
        // 降级字幕
      }
    }
    setIsSpeaking(false);
    return false;
  }, []);

  const speakStep = useCallback(
    (stepIndex: number) => {
      const step = recipe.steps[stepIndex];
      if (!step) return;
      const warnText = step.warning ? ` 请注意安全：${step.warning}` : '';
      const tipText = step.tip ? ` 小贴士：${step.tip}` : '';
      const fullText = `第 ${step.stepNumber} 步，${step.title}。${step.detail}${warnText}${tipText}`;
      const ok = speakUtterance(fullText);
      if (!ok) {
        showToast('已开启大字免触屏语音字幕引导', 'info');
      }
    },
    [recipe.steps, speakUtterance, showToast]
  );

  const handleFinishDish = useCallback(() => {
    clearAutoAdvance();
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
        note: `按 ${servings} 人份完成「${recipe.name}」，全程免触屏语音与隔空手势跟做。`,
        moodEmoji: '✦',
      });
    }
    setShowCheerModal(true);
  }, [clearAutoAdvance, stopSpeech, recipe.id, recipe.name, recipe.art, recipe.steps, servings, addCheckIn]);

  const handleGoStep = useCallback(
    (nextIdx: number, options?: { autoSpeak?: boolean }) => {
      clearAutoAdvance();
      stopSpeech();
      setTimerRunning(false);
      const safeIdx = Math.min(recipe.steps.length - 1, Math.max(0, nextIdx));
      setCurrentStepIdx(safeIdx);
      setTimerSec(recipe.steps[safeIdx]?.durationSec ?? 60);
      setVoiceCaption('');
      if (options?.autoSpeak) {
        speakStep(safeIdx);
      }
    },
    [clearAutoAdvance, stopSpeech, recipe.steps, speakStep]
  );

  const handleStartVoiceTimer = useCallback(() => {
    clearAutoAdvance();
    const step = recipe.steps[currentStepIdx];
    if (!step) return;
    const baseSec = step.durationSec ?? 60;
    const effectiveSec = timerSec <= 0 ? baseSec : timerSec;
    if (timerSec <= 0) {
      setTimerSec(baseSec);
    }
    setTimerRunning(true);
    const minHint = effectiveSec >= 60 ? `${Math.round(effectiveSec / 60)} 分钟` : `${effectiveSec} 秒`;
    speakUtterance(`第 ${step.stepNumber} 步倒计时开始，共 ${minHint}，计时结束将自动标记完成`);
    showToast(`第 ${step.stepNumber} 步语音计时已开启（${formatTimer(effectiveSec)}）`, 'info');
  }, [clearAutoAdvance, recipe.steps, currentStepIdx, timerSec, speakUtterance, showToast]);

  const handlePauseTimer = useCallback(() => {
    clearAutoAdvance();
    setTimerRunning(false);
    showToast('已暂停本步倒计时', 'info');
  }, [clearAutoAdvance, showToast]);

  // 步骤倒计时器每秒递减；归零触发 timerZeroSeq 信号
  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerZeroSeq((seq) => seq + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // 倒计时归零后的自动标记完成 + 语音播报 + 自动推进下一步 / 弹窗打卡
  const lastProcessedZeroSeqRef = useRef(0);
  useEffect(() => {
    if (timerZeroSeq === 0 || timerZeroSeq === lastProcessedZeroSeqRef.current) return;
    lastProcessedZeroSeqRef.current = timerZeroSeq;

    const step = recipe.steps[currentStepIdx];
    if (!step) return;

    markStepCompleted(step.stepNumber);

    const isLastStep = currentStepIdx >= recipe.steps.length - 1;
    if (isLastStep) {
      speakUtterance(`第 ${step.stepNumber} 步已完成，整道${recipe.name}顺利出锅啦！`);
      showToast(`第 ${step.stepNumber} 步已完成，全部步骤大功告成！`, 'success');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        handleFinishDish();
      }, 1200);
    } else {
      const nextStepIdx = currentStepIdx + 1;
      speakUtterance(`第 ${step.stepNumber} 步已完成，准备进入下一步`);
      showToast(`第 ${step.stepNumber} 步已自动标记完成，即将进入第 ${nextStepIdx + 1} 步`, 'success');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        setCurrentStepIdx(nextStepIdx);
        setTimerSec(recipe.steps[nextStepIdx]?.durationSec ?? 60);
        setVoiceCaption('');
      }, 1400);
    }
  }, [
    timerZeroSeq,
    recipe.steps,
    recipe.name,
    currentStepIdx,
    markStepCompleted,
    speakUtterance,
    showToast,
    clearAutoAdvance,
    handleFinishDish,
  ]);

  // 语音指令处理（使用 ref 保持最新闭包，避免识别器频繁重启）
  const voiceCommandHandlerRef = useRef<(transcript: string) => void>(() => {});
  voiceCommandHandlerRef.current = (rawTranscript: string) => {
    const text = rawTranscript.replace(/\s+/g, '');
    if (!text) return;
    setLastVoiceTranscript(text);

    if (/开始计时|启动计时|倒计时|开始定时/.test(text)) {
      handleStartVoiceTimer();
    } else if (/暂停计时|停止计时|暂停/.test(text)) {
      handlePauseTimer();
    } else if (/下一步|下步|下一条/.test(text)) {
      if (currentStep) markStepCompleted(currentStep.stepNumber);
      if (currentStepIdx >= recipe.steps.length - 1) {
        handleFinishDish();
      } else {
        handleGoStep(currentStepIdx + 1, { autoSpeak: true });
        showToast(`语音指令：已进入第 ${currentStepIdx + 2} 步`, 'success');
      }
    } else if (/上一步|上步|上一条/.test(text)) {
      if (currentStepIdx > 0) {
        handleGoStep(currentStepIdx - 1, { autoSpeak: true });
        showToast(`语音指令：已返回第 ${currentStepIdx} 步`, 'info');
      } else {
        showToast('已经是第 1 步啦', 'info');
      }
    } else if (/重播|再说一遍|朗读|再读/.test(text)) {
      speakStep(currentStepIdx);
      showToast('语音指令：正在重播本步', 'info');
    }
  };

  const toggleVoiceCommandListening = useCallback(() => {
    if (voiceCmdListening) {
      shouldKeepListeningRef.current = false;
      setVoiceCmdListening(false);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // 忽略
        }
        recognitionRef.current = null;
      }
      showToast('已关闭语音指令监听', 'info');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('当前浏览器不支持语音识别，可竖大拇指隔空手势或点底部按钮触发计时', 'info');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'zh-CN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onstart = () => {
        setVoiceCmdListening(true);
      };
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result && result.isFinal && result[0]?.transcript) {
            voiceCommandHandlerRef.current(result[0].transcript);
          }
        }
      };
      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          shouldKeepListeningRef.current = false;
          setVoiceCmdListening(false);
          showToast('麦克风权限未开启，可直接使用隔空手势 👍 或底部按钮计时', 'info');
        }
      };
      recognition.onend = () => {
        if (shouldKeepListeningRef.current) {
          try {
            recognition.start();
          } catch {
            shouldKeepListeningRef.current = false;
            setVoiceCmdListening(false);
          }
        } else {
          setVoiceCmdListening(false);
        }
      };

      shouldKeepListeningRef.current = true;
      recognitionRef.current = recognition;
      recognition.start();
      showToast('语音指令已开启：可说“开始计时 / 暂停计时 / 下一步 / 上一步 / 重播”', 'success');
    } catch {
      shouldKeepListeningRef.current = false;
      setVoiceCmdListening(false);
      showToast('语音识别启动受限，可使用隔空手势 👍 或底部按钮触发计时', 'info');
    }
  }, [voiceCmdListening, showToast]);

  const openVoiceGuideAt = useCallback(
    (idx: number) => {
      clearAutoAdvance();
      const safeIdx = Math.min(recipe.steps.length - 1, Math.max(0, idx));
      setCurrentStepIdx(safeIdx);
      setTimerRunning(false);
      setTimerSec(recipe.steps[safeIdx]?.durationSec ?? 60);
      setVoiceGuideOpen(true);
      speakStep(safeIdx);
    },
    [clearAutoAdvance, recipe.steps, speakStep]
  );

  const handleToggleGesture = useCallback(() => {
    const next = !gestureEnabled;
    setGestureEnabled(next);
    showToast(
      next ? '已开启 MediaPipe 21 点隔空手势控播' : '已关闭隔空手势控播',
      next ? 'success' : 'info'
    );
  }, [gestureEnabled, setGestureEnabled, showToast]);

  const handleEnterLandscapeGestureMode = useCallback(() => {
    if (!gestureEnabled) {
      setGestureEnabled(true);
    }
    setIsLandscapeMode(true);
    showToast('已进入横屏隔空手势跟做：挥手切步、张掌暂停、竖大拇指开启计时', 'success');
  }, [gestureEnabled, setGestureEnabled, setIsLandscapeMode, showToast]);

  const handleGestureFeedback = useCallback(
    (action: HandGestureKind, label: string) => {
      reportGestureFeedback(action, label);
    },
    [reportGestureFeedback]
  );

  const handleShare = () => {
    const shareText = `我在「掌饭小厨」学做【${recipe.name}】（${servings}人份 · ${recipe.cookTime}分钟），图解计量 + 横屏隔空手势免触屏跟做超省心。`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    showToast('已复制食谱分享口令，快发给饭搭子吧', 'success');
  };

  const headerStyle: React.CSSProperties = isModern
    ? {
        backgroundColor: 'var(--glass-bg-strong)',
        backdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
        WebkitBackdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
        borderColor: 'var(--glass-border, var(--border))',
      }
    : {
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border)',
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
        className="py-2.5 border-b last:border-b-0 space-y-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {ing.name}
            </span>
            {hasInFridge && (
              <span
                className="text-[9.5px] font-semibold px-1.5 py-0.5 shrink-0"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  color: 'var(--success)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                冰箱已有
              </span>
            )}
          </div>
          {ing.note && (
            <span className="text-[10px] truncate max-w-[52%] text-right" style={{ color: 'var(--text-muted)' }}>
              {ing.note}
            </span>
          )}
        </div>

        <MeasureVisual
          friendlyUnit={ing.friendlyUnit}
          standardUnit={ing.unit}
          amount={scaledStd}
          friendlyText={friendlyText}
          standardText={stdText}
        />
      </div>
    );
  };

  const renderCheerModal = () =>
    showCheerModal ? (
      <div
        className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade"
        style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
        onClick={() => setShowCheerModal(false)}
      >
        <div
          className="zf-modal w-full max-w-[360px] p-5 text-center space-y-4 animate-zf-pop max-h-[92%] overflow-y-auto no-scrollbar"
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

          <div
            className="p-3 text-left space-y-2"
            style={{
              backgroundColor: 'var(--bg-page)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <div
              className="flex items-center gap-1.5 text-xs font-bold pb-1.5 border-b"
              style={{ color: 'var(--brand-strong)', borderColor: 'var(--border)' }}
            >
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
                setIsLandscapeMode(false);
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
                  setIsLandscapeMode(false);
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
    ) : null;

  // 横屏沉浸式 MediaPipe 隔空手势跟做视图（严格零裁切适配横屏画框）
  if (isLandscapeMode) {
    return (
      <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
        <header
          className="shrink-0 px-3 py-1.5 border-b flex items-center justify-between gap-2"
          style={headerStyle}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsLandscapeMode(false)}
              aria-label="退出横屏"
              className="zf-btn-secondary px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>竖屏详情</span>
            </button>
            <h1 className="zf-display text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {recipe.name}
            </h1>
            <span
              className="zf-num text-[10px] font-bold px-2 py-0.5 shrink-0"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-strong)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              已完成 {completedSteps.length}/{recipe.steps.length} 步
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoiceCommandListening}
              className="px-2.5 py-1 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: voiceCmdListening ? 'var(--brand)' : 'var(--bg-soft)',
                color: voiceCmdListening ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {voiceCmdListening ? <Mic className="w-3 h-3 animate-pulse" /> : <MicOff className="w-3 h-3" />}
              <span>{voiceCmdListening ? '语音指令监听中' : '语音指令'}</span>
            </button>
            <button
              type="button"
              onClick={handleFinishDish}
              className="zf-btn-primary px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer"
            >
              完成出锅
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 p-2 overflow-hidden">
          <CookingVideoStage
            recipeName={recipe.name}
            recipeArt={recipe.art}
            steps={recipe.steps}
            currentStepIdx={currentStepIdx}
            isLandscape={isLandscapeMode}
            onToggleLandscape={() => setIsLandscapeMode(!isLandscapeMode)}
            onStepChange={(nextIdx) => handleGoStep(nextIdx)}
            onAutoCompleteStep={markStepCompleted}
            timerSec={timerSec}
            timerRunning={timerRunning}
            onStartVoiceTimer={handleStartVoiceTimer}
            onPauseTimer={handlePauseTimer}
            gestureEnabled={gestureEnabled}
            onToggleGesture={handleToggleGesture}
            onGestureFeedback={handleGestureFeedback}
            videos={recipeVideos}
          />
        </div>

        {renderCheerModal()}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶栏：< 返回 + 标题 + 横屏手势快捷入口 + 点赞 / 收藏 / 分享 */}
      <header
        className="shrink-0 pt-safe px-3.5 pb-2.5 border-b flex items-center justify-between gap-2"
        style={headerStyle}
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

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleEnterLandscapeGestureMode}
            aria-label="横屏隔空手势跟做"
            title="开启横屏 MediaPipe 隔空手势跟做"
            className="h-8 px-2 flex items-center gap-1 text-[10.5px] font-bold cursor-pointer"
            style={{
              backgroundColor: gestureEnabled ? 'var(--brand)' : 'var(--brand-soft)',
              color: gestureEnabled ? 'var(--text-on-brand, #FFFFFF)' : 'var(--brand-strong)',
              border: '1px solid var(--brand)',
              borderRadius: 'var(--r-btn)',
            }}
          >
            <Hand className="w-3.5 h-3.5" />
            <span>横屏手势</span>
          </button>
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
      <div className="flex-1 overflow-y-auto px-4 pt-3.5 pb-6 space-y-4 no-scrollbar">
        {/* 醒目「横屏隔空手势跟做」快捷演示入口卡 */}
        <section
          className="px-3 py-2.5 flex items-center justify-between gap-2.5 border"
          style={{
            background: 'var(--gradient-hero)',
            borderColor: 'var(--brand)',
            borderRadius: 'var(--r-card)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 shrink-0 flex items-center justify-center"
              style={{
                backgroundColor: 'var(--brand)',
                color: 'var(--text-on-brand, #FFFFFF)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                横屏隔空手势跟做 · MediaPipe 21 点识别
              </div>
              <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                手沾油水不碰屏：挥手切步 · 张掌暂停 · 竖大拇指语音计时
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnterLandscapeGestureMode}
            className="zf-btn-primary shrink-0 px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>横屏开启</span>
          </button>
        </section>

        {/* 真视频横屏 + 隔空手势教学舞台（替代原静态假预览封面） */}
        <div className="space-y-2.5">
          <CookingVideoStage
            recipeName={recipe.name}
            recipeArt={recipe.art}
            steps={recipe.steps}
            currentStepIdx={currentStepIdx}
            isLandscape={isLandscapeMode}
            onToggleLandscape={() => setIsLandscapeMode(!isLandscapeMode)}
            onStepChange={(nextIdx) => handleGoStep(nextIdx)}
            onAutoCompleteStep={markStepCompleted}
            timerSec={timerSec}
            timerRunning={timerRunning}
            onStartVoiceTimer={handleStartVoiceTimer}
            onPauseTimer={handlePauseTimer}
            gestureEnabled={gestureEnabled}
            onToggleGesture={handleToggleGesture}
            onGestureFeedback={handleGestureFeedback}
            videos={recipeVideos}
          />

          {/* 杂志批注：小厨秘诀 */}
          <div className="zf-card px-3.5 py-2.5">
            <div
              className="pl-2.5 text-xs leading-relaxed"
              style={{ borderLeft: '2px solid var(--brand)', color: 'var(--text-secondary)' }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>小厨秘诀 · </strong>
              {recipe.chefTip}
            </div>
          </div>
        </div>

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
                  配瓷勺 / 手掌 / 拳头 / 茶杯实物参照图示，告别“少许/适量”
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

        {/* 用料清单：全量接入 MeasureVisual 直观计量参照图示 */}
        <section className="zf-card p-3.5 space-y-3">
          <div className="flex items-end justify-between pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow">VISUAL MEASUREMENT GUIDE</div>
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
              实物参照 · 告别“少许”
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

        {/* 分步教学：统一完整详尽步骤（无新手/进阶割裂、无手动勾选、语音计时自动标记完成） */}
        <section className="space-y-2.5">
          <div className="flex items-end justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
            <div>
              <div className="zf-eyebrow">STEP BY STEP · HANDS-FREE</div>
              <h2 className="zf-display zf-num text-sm font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                分步教学 · 共 {recipe.steps.length} 步（已完成 {completedSteps.length}/{recipe.steps.length}）
              </h2>
            </div>

            <button
              type="button"
              onClick={toggleVoiceCommandListening}
              className="px-2.5 py-1 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
              style={{
                backgroundColor: voiceCmdListening ? 'var(--brand)' : 'var(--bg-soft)',
                color: voiceCmdListening ? 'var(--text-on-brand, #FFFFFF)' : 'var(--brand-strong)',
                border: '1px solid var(--brand)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              {voiceCmdListening ? <Mic className="w-3 h-3 animate-pulse" /> : <MicOff className="w-3 h-3" />}
              <span>{voiceCmdListening ? '语音指令监听中' : '开启语音指令'}</span>
            </button>
          </div>

          {/* 语音指令提示条 */}
          <div
            className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] border"
            style={{
              backgroundColor: voiceCmdListening ? 'var(--brand-soft)' : 'var(--bg-soft)',
              borderColor: voiceCmdListening ? 'var(--brand)' : 'var(--border)',
              borderRadius: 'var(--r-btn)',
              color: voiceCmdListening ? 'var(--brand-strong)' : 'var(--text-secondary)',
            }}
          >
            <div className="min-w-0 truncate">
              {voiceCmdListening
                ? lastVoiceTranscript
                  ? `已识别语音：「${lastVoiceTranscript}」`
                  : '正在监听语音指令：说“开始计时 / 暂停计时 / 下一步 / 上一步 / 重播”'
                : '免触屏自动标记：倒计时归零自动完成本步并进入下一步，无需油手点勾选'}
            </div>
            <span className="zf-num shrink-0 font-bold" style={{ color: 'var(--brand-strong)' }}>
              {formatTimer(timerSec)}
            </span>
          </div>

          <div className="space-y-2.5">
            {recipe.steps.map((step, idx) => {
              const done = completedSteps.includes(step.stepNumber);
              const isActive = idx === currentStepIdx;
              const stepCode = String(step.stepNumber).padStart(2, '0');

              const statusBadge = done
                ? {
                    label: '已完成',
                    bg: 'var(--success-soft)',
                    color: 'var(--success)',
                  }
                : isActive
                  ? {
                      label: timerRunning ? `进行中 · ${formatTimer(timerSec)}` : '当前进行中',
                      bg: 'var(--brand-soft)',
                      color: 'var(--brand-strong)',
                    }
                  : {
                      label: '待进行',
                      bg: 'var(--bg-soft)',
                      color: 'var(--text-muted)',
                    };

              return (
                <div
                  key={step.stepNumber}
                  className="zf-card p-3.5 space-y-2.5 transition-colors"
                  style={
                    done
                      ? { borderColor: 'var(--success)' }
                      : isActive
                        ? { borderColor: 'var(--brand)', boxShadow: 'var(--shadow-card)' }
                        : undefined
                  }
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

                  {/* 统一呈现清晰、不跳步的详细步骤说明 */}
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {step.detail}
                  </p>

                  {/* 安全风险提醒：始终展示，绝不隐藏 */}
                  {step.warning && (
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
                        <strong>安全风险提醒：</strong>
                        {step.warning}
                      </div>
                    </div>
                  )}

                  {/* 烹饪贴士：始终展示，绝不隐藏 */}
                  {step.tip && (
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

                  {/* 状态徽章栏（已取消手动勾选按钮，改为清晰状态指示 + 切至当前步跟做） */}
                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    <span
                      className="zf-num inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold"
                      style={{
                        backgroundColor: statusBadge.bg,
                        color: statusBadge.color,
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${isActive && timerRunning ? 'animate-pulse' : ''}`}
                          style={{ backgroundColor: statusBadge.color }}
                        />
                      )}
                      {statusBadge.label}
                    </span>

                    {isActive ? (
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {done ? '本步已自动记录完成' : '语音/手势计时归零自动完成'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGoStep(idx)}
                        className="text-[10.5px] font-semibold cursor-pointer"
                        style={{ color: 'var(--brand)' }}
                      >
                        定位到此步跟做 →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 底部主操作栏（已移除旧版 pr-28，FloatingChef 在 recipe-learn 自动隐藏） */}
      <div
        className="shrink-0 px-4 py-3 border-t pb-safe flex items-center gap-2"
        style={headerStyle}
      >
        <button
          type="button"
          onClick={toggleVoiceCommandListening}
          aria-label={voiceCmdListening ? '关闭语音指令监听' : '开启语音指令监听'}
          className="zf-btn-secondary w-11 h-11 flex items-center justify-center shrink-0 cursor-pointer"
          style={
            voiceCmdListening
              ? {
                  backgroundColor: 'var(--brand-soft)',
                  borderColor: 'var(--brand)',
                  color: 'var(--brand-strong)',
                }
              : undefined
          }
          title="语音指令：开始计时 / 暂停计时 / 下一步 / 上一步 / 重播"
        >
          {voiceCmdListening ? <Mic className="w-4 h-4 animate-pulse" /> : <MicOff className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={timerRunning ? handlePauseTimer : handleStartVoiceTimer}
          className="zf-btn-primary flex-1 h-11 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {timerRunning ? <Pause className="w-4 h-4 shrink-0" /> : <Timer className="w-4 h-4 shrink-0" />}
          <span className="truncate zf-num">
            {timerRunning
              ? `第 ${currentStep?.stepNumber ?? 1} 步计时中 ${formatTimer(timerSec)} · 暂停`
              : `第 ${currentStep?.stepNumber ?? 1} 步 · 一键自动计时`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openVoiceGuideAt(currentStepIdx)}
          className="zf-btn-secondary h-11 px-3 text-xs font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Volume2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
          <span>大字语音</span>
        </button>
      </div>

      {/* 免触屏语音引导全屏聚焦模式 */}
      {voiceGuideOpen && currentStep && (
        <div
          className="absolute inset-0 z-50 flex flex-col animate-zf-fade"
          style={{ backgroundColor: 'var(--bg-page)' }}
        >
          <div
            className="shrink-0 pt-safe px-4 pb-3 border-b flex items-center justify-between gap-2"
            style={headerStyle}
          >
            <div className="min-w-0">
              <div className="zf-eyebrow zf-num">
                VOICE GUIDE · STEP {String(currentStepIdx + 1).padStart(2, '0')} /{' '}
                {String(recipe.steps.length).padStart(2, '0')}
              </div>
              <h2 className="zf-display text-sm font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                {recipe.name}（{servings}人份）
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleVoiceCommandListening}
                className="px-2.5 h-9 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: voiceCmdListening ? 'var(--brand)' : 'var(--bg-soft)',
                  color: voiceCmdListening ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-secondary)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                {voiceCmdListening ? <Mic className="w-3.5 h-3.5 animate-pulse" /> : <MicOff className="w-3.5 h-3.5" />}
                <span>{voiceCmdListening ? '监听中' : '语音指令'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSpeech();
                  setVoiceGuideOpen(false);
                }}
                aria-label="退出语音引导"
                className="zf-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="h-[3px] w-full" style={{ backgroundColor: 'var(--bg-soft)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${((currentStepIdx + 1) / recipe.steps.length) * 100}%`,
                backgroundColor: 'var(--brand)',
              }}
            />
          </div>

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
                  {voiceCmdListening
                    ? lastVoiceTranscript
                      ? `语音指令识别：「${lastVoiceTranscript}」`
                      : '语音监听已开：直接说出“开始计时 / 暂停计时 / 下一步 / 上一步 / 重播”'
                    : isSpeaking
                      ? '小厨正在朗读本步操作，倒计时结束将自动标记完成并切下一步。'
                      : voiceCaption
                        ? '已开启大字语音字幕，可点击下方按钮重听或开始自动计时。'
                        : '双手沾油沾水时，可开启语音指令或返回横屏使用隔空手势操控。'}
                </div>
              </div>

              <div className="zf-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="zf-num text-xs font-bold" style={{ color: 'var(--brand)' }}>
                    STEP {String(currentStep.stepNumber).padStart(2, '0')}
                  </div>
                  <span
                    className="text-[10.5px] font-semibold px-2 py-0.5"
                    style={
                      completedSteps.includes(currentStep.stepNumber)
                        ? {
                            backgroundColor: 'var(--success-soft)',
                            color: 'var(--success)',
                            borderRadius: 'var(--r-chip)',
                          }
                        : {
                            backgroundColor: 'var(--brand-soft)',
                            color: 'var(--brand-strong)',
                            borderRadius: 'var(--r-chip)',
                          }
                    }
                  >
                    {completedSteps.includes(currentStep.stepNumber) ? '已完成' : '当前进行中'}
                  </span>
                </div>

                <h3 className="zf-display text-lg font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {currentStep.title}
                </h3>
                <p className="text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {currentStep.detail}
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
                      安全风险提醒：{currentStep.warning}
                    </div>
                  </div>
                )}

                {currentStep.tip && (
                  <div
                    className="p-3 text-xs leading-relaxed"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      borderLeft: '2px solid var(--accent)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <strong style={{ color: 'var(--text-primary)' }}>贴士：</strong>
                    {currentStep.tip}
                  </div>
                )}
              </div>

              {/* 自动标记完成的步骤倒计时器 */}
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
                    <div className="zf-eyebrow">AUTO-COMPLETE TIMER</div>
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
                      clearAutoAdvance();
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
                    onClick={timerRunning ? handlePauseTimer : handleStartVoiceTimer}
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
                    {timerRunning ? '暂停计时' : '开始自动计时'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div
            className="shrink-0 p-4 pb-safe border-t space-y-2.5"
            style={headerStyle}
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
                onClick={() => handleGoStep(currentStepIdx - 1, { autoSpeak: true })}
                className="zf-btn-secondary py-4 text-sm font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-5 h-5" />
                上一步
              </button>

              {currentStepIdx < recipe.steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    markStepCompleted(currentStep.stepNumber);
                    handleGoStep(currentStepIdx + 1, { autoSpeak: true });
                  }}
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

      {renderCheerModal()}
    </div>
  );
};

export default RecipeLearnPage;
