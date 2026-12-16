import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChefHat,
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
import { SubPageHeader } from '../components/common/SubPageHeader';
import { MoodBadge } from '../components/common/MoodFaceIcon';
import { MeasureVisual, SeasoningSpoonGuideCard } from '../components/kitchen/MeasureVisual';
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

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 8;

function clampServings(val: number): number {
  if (!Number.isFinite(val)) return MIN_SERVINGS;
  return Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(val)));
}

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * 将数值转换为清晰易懂的中文度量（零模糊「少许 / 一小撮」）
 */
function formatFriendlyAmount(value: number, friendlyUnit: string): string {
  const safeVal = Math.max(0.25, value);
  if (safeVal <= 0.3) return `1/4 ${friendlyUnit}`;
  if (Math.abs(safeVal - 0.33) < 0.06) return `1/3 ${friendlyUnit}`;
  if (Math.abs(safeVal - 0.5) < 0.08) return `半${friendlyUnit}`;
  if (Math.abs(safeVal - 0.75) < 0.08) return `3/4 ${friendlyUnit}`;
  const rounded = Math.round(safeVal * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded} ${friendlyUnit}`;
  }
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  if (Math.abs(frac - 0.5) < 0.1 && whole >= 1) {
    return `${whole}.5 ${friendlyUnit}`;
  }
  return `${rounded} ${friendlyUnit}`;
}

function formatStandardAmount(value: number, unit: string): string {
  const safe = Math.max(0.5, value);
  const rounded = safe < 10 ? Math.round(safe * 10) / 10 : Math.round(safe);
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
    profile,
    recipes,
    fridgeItems,
    selectedMoodId,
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

  const recipe = getRecipeById(recipeId) ?? recipes[0];

  const [servings, setServings] = useState<number>(() =>
    clampServings(initialServings ?? profile.defaultServings ?? recipe.baseServings)
  );
  const [servingsDraft, setServingsDraft] = useState<string>(() =>
    String(clampServings(initialServings ?? profile.defaultServings ?? recipe.baseServings))
  );

  // 自动标记完成的步骤（倒计时归零或视频/手势/语音推进自动记录）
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

  const updateServings = useCallback((nextVal: number) => {
    const clamped = clampServings(nextVal);
    setServings(clamped);
    setServingsDraft(String(clamped));
  }, []);

  const handleServingsInputChange = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '').slice(0, 2);
    setServingsDraft(digitsOnly);
    if (!digitsOnly) return;
    const parsed = Number(digitsOnly);
    if (Number.isFinite(parsed) && parsed >= MIN_SERVINGS) {
      const clamped = clampServings(parsed);
      setServings(clamped);
      if (parsed > MAX_SERVINGS) {
        setServingsDraft(String(MAX_SERVINGS));
      }
    }
  };

  const handleServingsInputBlur = () => {
    const parsed = Number(servingsDraft);
    const clamped = Number.isFinite(parsed) && parsed >= MIN_SERVINGS ? clampServings(parsed) : servings;
    setServings(clamped);
    setServingsDraft(String(clamped));
  };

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
        moodId: selectedMoodId,
      });
    }
    setShowCheerModal(true);
  }, [
    clearAutoAdvance,
    stopSpeech,
    recipe.id,
    recipe.name,
    recipe.art,
    recipe.steps,
    servings,
    selectedMoodId,
    addCheckIn,
  ]);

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
    const shareText = `我在「掌饭小厨」学做【${recipe.name}】（${servings}人份 · ${recipe.cookTime}分钟），勺子+克数双标注 + 横屏隔空手势免触屏跟做超省心。`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareText).catch(() => {});
    }
    showToast('已复制食谱分享口令，快发给饭搭子吧', 'success');
  };

  /**
   * 渲染单行食材（无复选框/打勾圆圈，清晰呈现主料或双标注调料）
   */
  const renderIngredientRow = (ing: RecipeIngredient) => {
    const scaledFriendly = ing.friendlyPerBase * scaleFactor;
    const scaledStd = ing.baseAmount * scaleFactor;
    const scaledSpoonCount =
      typeof ing.spoonCount === 'number'
        ? ing.spoonCount * scaleFactor
        : ing.isSeasoning
          ? scaledFriendly
          : undefined;
    const friendlyText = formatFriendlyAmount(scaledFriendly, ing.friendlyUnit);
    const stdText = formatStandardAmount(scaledStd, ing.unit);
    const hasInFridge = !ing.isSeasoning && isInFridge(ing.name);

    return (
      <div
        key={ing.name}
        className="py-2.5 border-b border-[#E8EFE3] last:border-b-0 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#91A982] shrink-0" aria-hidden="true" />
            <span className="text-[13.5px] font-bold text-[#42483F] truncate">{ing.name}</span>
            {hasInFridge && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] shrink-0">
                冰箱已有
              </span>
            )}
          </div>
          {ing.note && (
            <span className="text-[10.5px] text-[#8A9185] truncate max-w-[54%] text-right">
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
          isSeasoning={Boolean(ing.isSeasoning)}
          spoonCount={scaledSpoonCount}
          spoonType={ing.spoonType}
          gramHint={ing.gramHint}
        />
      </div>
    );
  };

  const renderCheerModal = () =>
    showCheerModal ? (
      <div
        className="absolute inset-0 z-50 flex items-center justify-center p-4 animate-zf-fade bg-[#42483F]/40 backdrop-blur-[2px]"
        onClick={() => setShowCheerModal(false)}
      >
        <div
          className="w-full max-w-[360px] bg-[#FAFAF6] rounded-[26px] border border-[#E8EFE3] shadow-2xl p-5 text-center space-y-4 animate-zf-pop max-h-[92%] overflow-y-auto no-scrollbar"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex flex-col items-center gap-2">
            <ChefMascot mood="cheer" size={58} />
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              已自动保存至「我的-打卡」
            </span>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-[18px] font-bold text-[#42483F]">{recipe.name} · 顺利出锅</h3>
            <p className="text-[12.5px] text-[#687063] leading-relaxed">
              无论是独自享用还是与家人同桌，认真为自己准备一顿热乎饭的时刻都很值得珍藏。小厨一直陪着你，趁热享用吧。
            </p>
          </div>

          <div className="bg-white rounded-[18px] border border-[#E8EFE3] p-3 text-left space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E8EFE3]">
              <span className="text-xs font-bold text-[#5B7350]">本次下厨心情打卡</span>
              <MoodBadge mood={selectedMoodId} size="xs" showLabel />
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[12px] bg-[#FAFAF6] border border-[#E8EFE3] py-1.5 px-1">
                <div className="text-[10px] text-[#8A9185]">完成份量</div>
                <div className="zf-num text-[12.5px] font-bold text-[#42483F] mt-0.5">
                  {servings} 人份
                </div>
              </div>
              <div className="rounded-[12px] bg-[#FAFAF6] border border-[#E8EFE3] py-1.5 px-1">
                <div className="text-[10px] text-[#8A9185]">烹饪耗时</div>
                <div className="zf-num text-[12.5px] font-bold text-[#42483F] mt-0.5">
                  {recipe.cookTime} 分钟
                </div>
              </div>
              <div className="rounded-[12px] bg-[#FAFAF6] border border-[#E8EFE3] py-1.5 px-1">
                <div className="text-[10px] text-[#8A9185]">完成步骤</div>
                <div className="zf-num text-[12.5px] font-bold text-[#5B7350] mt-0.5">
                  {recipe.steps.length}/{recipe.steps.length} 步
                </div>
              </div>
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
              className="w-full py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[13px] font-bold shadow-xs cursor-pointer"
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
                className="py-2 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold cursor-pointer"
              >
                找小厨聊两句
              </button>
              <button
                type="button"
                onClick={() => setShowCheerModal(false)}
                className="py-2 rounded-full bg-white border border-[#E8EFE3] text-[#687063] text-[12px] font-semibold cursor-pointer"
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
      <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
        <header className="shrink-0 px-3 py-1.5 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsLandscapeMode(false)}
              aria-label="退出横屏"
              className="px-2.5 py-1 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              <span>竖屏详情</span>
            </button>
            <h1 className="text-[13px] font-bold text-[#42483F] truncate">{recipe.name}</h1>
            <span className="zf-num text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] shrink-0">
              已完成 {completedSteps.length}/{recipe.steps.length} 步
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoiceCommandListening}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                voiceCmdListening
                  ? 'bg-[#91A982] text-white border-[#91A982]'
                  : 'bg-white text-[#5C6657] border-[#E8EFE3]'
              }`}
            >
              {voiceCmdListening ? <Mic className="w-3 h-3 animate-pulse" /> : <MicOff className="w-3 h-3" />}
              <span>{voiceCmdListening ? '语音指令监听中' : '语音指令'}</span>
            </button>
            <button
              type="button"
              onClick={handleFinishDish}
              className="px-3 py-1 rounded-full bg-[#E99A68] hover:bg-[#df8c56] text-white text-[10.5px] font-bold cursor-pointer"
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
    <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
      {/* 统一二级页顶栏（单一标准 ChevronLeft 返回按钮） */}
      <SubPageHeader
        title={recipe.name}
        onBack={goBack}
        rightSlot={
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleEnterLandscapeGestureMode}
              aria-label="横屏隔空手势跟做"
              title="开启横屏 MediaPipe 隔空手势跟做"
              className={`h-8 px-2.5 rounded-full flex items-center gap-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
                gestureEnabled
                  ? 'bg-[#91A982] text-white shadow-xs'
                  : 'bg-[#E8EFE3] text-[#5B7350] hover:bg-[#DCE7D5]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">手势</span>
            </button>
            <button
              type="button"
              aria-label="点赞食谱"
              onClick={() => toggleLike('recipes', recipe.id)}
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                liked ? 'bg-[#FDF0EA] text-[#E99A68]' : 'bg-[#E8EFE3]/85 text-[#5C6657]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              aria-label="收藏食谱"
              onClick={() => toggleFavorite('recipes', recipe.id)}
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                faved ? 'bg-[#91A982] text-white' : 'bg-[#E8EFE3]/85 text-[#5C6657]'
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={faved ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              aria-label="分享食谱"
              onClick={handleShare}
              className="w-8 h-8 rounded-full bg-[#E8EFE3]/85 text-[#5C6657] hover:bg-[#DCE7D5] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      />

      {/* 主滚动内容 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6 space-y-4 no-scrollbar">
        {/* 横屏隔空手势跟做快捷卡 */}
        <section className="rounded-[20px] px-3.5 py-2.5 bg-gradient-to-r from-[#EEF4EA] via-[#FAFAF6] to-[#FDF1E8] border border-[#91A982]/35 flex items-center justify-between gap-2.5 shadow-[0_3px_12px_rgba(66,72,63,0.04)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[14px] bg-[#91A982] text-white shrink-0 flex items-center justify-center shadow-xs">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[12.5px] font-bold text-[#42483F] truncate">
                横屏隔空手势跟做 · MediaPipe 21 点识别
              </div>
              <div className="text-[10.5px] text-[#687063] truncate mt-0.5">
                手沾油水不碰屏：挥手切步 · 张掌暂停 · 竖拇指语音计时
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnterLandscapeGestureMode}
            className="shrink-0 px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shadow-xs"
          >
            <Maximize2 className="w-3 h-3" />
            <span>横屏开启</span>
          </button>
        </section>

        {/* 真视频横屏 + 隔空手势教学舞台 */}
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

          {/* 掌饭小贴士 */}
          <div className="rounded-[18px] bg-[#E8EFE3]/65 border border-[#91A982]/20 px-3.5 py-2.5 flex items-start gap-2.5">
            <ChefHat className="w-4 h-4 text-[#5B7350] shrink-0 mt-0.5" />
            <div className="text-[12px] leading-relaxed text-[#5C6657]">
              <strong className="text-[#42483F]">掌饭小贴士 · </strong>
              {recipe.chefTip}
            </div>
          </div>
        </div>

        {/* 耗时 / 难度 / 热量 + 可直接输入数字的用餐人数换算器 (1–8人) */}
        <section className="bg-white rounded-[22px] border border-[#E8EFE3] shadow-[0_3px_12px_rgba(66,72,63,0.04)] overflow-hidden">
          <div className="grid grid-cols-3 divide-x divide-[#E8EFE3] border-b border-[#E8EFE3]">
            <div className="p-2.5 text-center">
              <div className="text-[10.5px] text-[#8A9185]">烹饪耗时</div>
              <div className="zf-num text-[12.5px] font-bold text-[#42483F] mt-0.5 inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-[#91A982]" /> {recipe.cookTime} 分钟
              </div>
            </div>
            <div className="p-2.5 text-center">
              <div className="text-[10.5px] text-[#8A9185]">难度方式</div>
              <div className="text-[12.5px] font-bold text-[#42483F] mt-0.5">
                {recipe.difficulty} · {recipe.cookMethod}
              </div>
            </div>
            <div className="p-2.5 text-center">
              <div className="text-[10.5px] text-[#8A9185]">单份热量</div>
              <div className="zf-num text-[12.5px] font-bold text-[#42483F] mt-0.5 inline-flex items-center gap-1">
                <Flame className="w-3 h-3 text-[#E99A68]" /> {recipe.calories} kcal
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#FAFAF6]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#5B7350] flex items-center justify-center shrink-0">
                <Users className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-[12.5px] font-bold text-[#42483F]">
                  用餐人数（1–8 人 · 支持直输）
                </div>
                <div className="text-[10px] text-[#8A9185] truncate">
                  调整人数后主料、勺数与克数实时同步换算
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 bg-white border border-[#E8EFE3] rounded-full p-1">
              <button
                type="button"
                aria-label="减少人数"
                disabled={servings <= MIN_SERVINGS}
                onClick={() => updateServings(servings - 1)}
                className="w-6 h-6 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Minus className="w-3 h-3" />
              </button>
              <div className="inline-flex items-center px-1">
                <input
                  type="number"
                  inputMode="numeric"
                  aria-label="用餐人数（1至8人）"
                  min={MIN_SERVINGS}
                  max={MAX_SERVINGS}
                  value={servingsDraft}
                  onChange={(e) => handleServingsInputChange(e.target.value)}
                  onBlur={handleServingsInputBlur}
                  className="zf-num w-8 text-center text-[13px] font-bold text-[#5B7350] bg-transparent focus:outline-none focus:bg-[#E8EFE3]/50 rounded-md py-0.5 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <span className="text-[11px] font-semibold text-[#687063] pr-0.5">人</span>
              </div>
              <button
                type="button"
                aria-label="增加人数"
                disabled={servings >= MAX_SERVINGS}
                onClick={() => updateServings(servings + 1)}
                className="w-6 h-6 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
        </section>

        {/* 用料清单：无复选框 + 主料实物参照 + 调料双标注（勺子图示 + 克数/毫升）+ 调料参考勺子示例卡片 */}
        <section className="bg-white rounded-[22px] border border-[#E8EFE3] p-3.5 space-y-3.5 shadow-[0_3px_12px_rgba(66,72,63,0.04)]">
          <div className="flex items-end justify-between pb-2 border-b border-[#E8EFE3]">
            <div>
              <div className="text-[10px] font-semibold tracking-wider text-[#8A9185]">
                INGREDIENTS · {servings} 人份精准配比
              </div>
              <h2 className="zf-num text-[15px] font-bold text-[#42483F] mt-0.5">
                用料清单（共 {recipe.ingredients.length} 项）
              </h2>
            </div>
            <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350]">
              勺量 + 克数双标注
            </span>
          </div>

          {/* 主料 */}
          <div>
            <div className="text-[11px] font-bold text-[#687063] mb-1">主料清单</div>
            <div>{mainIngredients.map(renderIngredientRow)}</div>
          </div>

          {/* 调料参考勺子示例卡片 + 调料双标注清单 */}
          {seasoningIngredients.length > 0 && (
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#A45D41]">
                  调料用量 · 勺子图示 + 克/毫升双标注
                </span>
                <span className="text-[10px] text-[#8A9185]">随人数自动换算</span>
              </div>

              <SeasoningSpoonGuideCard defaultExpanded={true} />

              <div>{seasoningIngredients.map(renderIngredientRow)}</div>
            </div>
          )}
        </section>

        {/* 分步教学：统一完整详尽步骤（语音计时自动标记完成） */}
        <section className="space-y-2.5">
          <div className="flex items-end justify-between gap-2 pb-1.5 border-b border-[#E8EFE3]">
            <div>
              <div className="text-[10px] font-semibold tracking-wider text-[#8A9185]">
                STEP BY STEP · HANDS-FREE
              </div>
              <h2 className="zf-num text-[15px] font-bold text-[#42483F] mt-0.5">
                分步教学 · 共 {recipe.steps.length} 步（已完成 {completedSteps.length}/{recipe.steps.length}）
              </h2>
            </div>

            <button
              type="button"
              onClick={toggleVoiceCommandListening}
              className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 border transition-colors ${
                voiceCmdListening
                  ? 'bg-[#91A982] text-white border-[#91A982]'
                  : 'bg-[#E8EFE3] text-[#5B7350] border-[#91A982]/35'
              }`}
            >
              {voiceCmdListening ? <Mic className="w-3 h-3 animate-pulse" /> : <MicOff className="w-3 h-3" />}
              <span>{voiceCmdListening ? '语音监听中' : '开启语音指令'}</span>
            </button>
          </div>

          {/* 语音指令提示条 */}
          <div
            className={`px-3 py-2 rounded-[14px] flex items-center justify-between gap-2 text-[11px] border ${
              voiceCmdListening
                ? 'bg-[#E8EFE3] border-[#91A982] text-[#42483F]'
                : 'bg-white border-[#E8EFE3] text-[#687063]'
            }`}
          >
            <div className="min-w-0 truncate">
              {voiceCmdListening
                ? lastVoiceTranscript
                  ? `已识别语音：「${lastVoiceTranscript}」`
                  : '正在监听：说“开始计时 / 暂停计时 / 下一步 / 上一步 / 重播”'
                : '免触屏自动推进：倒计时归零自动标记本步完成并进入下一步'}
            </div>
            <span className="zf-num shrink-0 font-bold text-[#5B7350]">{formatTimer(timerSec)}</span>
          </div>

          <div className="space-y-2.5">
            {recipe.steps.map((step, idx) => {
              const done = completedSteps.includes(step.stepNumber);
              const isActive = idx === currentStepIdx;
              const stepCode = String(step.stepNumber).padStart(2, '0');

              return (
                <div
                  key={step.stepNumber}
                  className={`bg-white rounded-[20px] p-3.5 space-y-2.5 border transition-all shadow-[0_2px_10px_rgba(66,72,63,0.03)] ${
                    done
                      ? 'border-[#91A982]/70 bg-[#F4F8F1]'
                      : isActive
                        ? 'border-[#91A982] ring-2 ring-[#91A982]/15'
                        : 'border-[#E8EFE3]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`zf-num w-6 h-6 rounded-full text-[11.5px] font-bold flex items-center justify-center shrink-0 ${
                          done
                            ? 'bg-[#91A982] text-white'
                            : isActive
                              ? 'bg-[#E99A68] text-white'
                              : 'bg-[#E8EFE3] text-[#5B7350]'
                        }`}
                      >
                        {stepCode}
                      </span>
                      <h3 className="text-[14px] font-bold text-[#42483F] leading-snug">
                        {step.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {step.durationSec && (
                        <span className="zf-num text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]">
                          {Math.max(1, Math.round(step.durationSec / 60))}m
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openVoiceGuideAt(idx)}
                        aria-label={`朗读第${step.stepNumber}步`}
                        className="w-7 h-7 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] flex items-center justify-center cursor-pointer transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <p className="text-[12.5px] leading-relaxed text-[#5C6657]">{step.detail}</p>

                  {step.warning && (
                    <div className="px-3 py-2 rounded-[14px] bg-[#FCECE8] border border-[#D96B52]/40 text-[#B84A32] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="text-[11px] leading-relaxed">
                        <strong>安全提醒：</strong>
                        {step.warning}
                      </div>
                    </div>
                  )}

                  {step.tip && (
                    <div className="px-3 py-2 rounded-[14px] bg-[#F7EFE8]/80 border-l-[3px] border-[#E99A68] text-[11px] text-[#687063]">
                      <strong className="text-[#42483F]">贴士：</strong>
                      {step.tip}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E8EFE3]">
                    <span
                      className={`zf-num inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold ${
                        done
                          ? 'bg-[#E8EFE3] text-[#5B7350]'
                          : isActive
                            ? 'bg-[#FDF1E8] text-[#C8643B]'
                            : 'bg-[#FAFAF6] text-[#8A9185]'
                      }`}
                    >
                      {done ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isActive
                              ? timerRunning
                                ? 'bg-[#E99A68] animate-pulse'
                                : 'bg-[#E99A68]'
                              : 'bg-[#B5BDB0]'
                          }`}
                        />
                      )}
                      {done
                        ? '已完成'
                        : isActive
                          ? timerRunning
                            ? `进行中 · ${formatTimer(timerSec)}`
                            : '当前步骤'
                          : '待进行'}
                    </span>

                    {isActive ? (
                      <span className="text-[10px] text-[#8A9185]">
                        {done ? '本步已自动记录完成' : '倒计时归零自动完成'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGoStep(idx)}
                        className="text-[11px] font-semibold text-[#5B7350] hover:text-[#42483F] cursor-pointer"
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

        {/* 完成出锅打卡主按钮 */}
        <div className="pt-1 pb-2">
          <button
            type="button"
            onClick={handleFinishDish}
            className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#e18d58] text-white text-[13.5px] font-bold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>做好啦！完成制作并打卡</span>
          </button>
        </div>
      </div>

      {/* 底部主操作栏 */}
      <div className="shrink-0 px-4 py-2.5 pb-safe bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3] flex items-center gap-2">
        <button
          type="button"
          onClick={toggleVoiceCommandListening}
          aria-label={voiceCmdListening ? '关闭语音指令监听' : '开启语音指令监听'}
          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer border transition-colors ${
            voiceCmdListening
              ? 'bg-[#91A982] text-white border-[#91A982]'
              : 'bg-white text-[#5C6657] border-[#E8EFE3] hover:bg-[#E8EFE3]'
          }`}
          title="语音指令：开始计时 / 暂停计时 / 下一步 / 上一步 / 重播"
        >
          {voiceCmdListening ? <Mic className="w-4 h-4 animate-pulse" /> : <MicOff className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={timerRunning ? handlePauseTimer : handleStartVoiceTimer}
          className="flex-1 h-10 px-3 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[12.5px] font-bold shadow-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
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
          className="h-10 px-3.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
        >
          <Volume2 className="w-4 h-4 text-[#5B7350]" />
          <span>大字语音</span>
        </button>
      </div>

      {/* 免触屏语音引导全屏聚焦模式 */}
      {voiceGuideOpen && currentStep && (
        <div className="absolute inset-0 z-50 flex flex-col animate-zf-fade bg-[#FAFAF6]">
          <div className="shrink-0 pt-safe px-4 pb-3 bg-[#FAFAF6]/95 border-b border-[#E8EFE3] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="zf-num text-[10.5px] font-bold text-[#5B7350]">
                大字语音引导 · 步骤 {String(currentStepIdx + 1).padStart(2, '0')} /{' '}
                {String(recipe.steps.length).padStart(2, '0')}
              </div>
              <h2 className="text-[15px] font-bold text-[#42483F] mt-0.5 truncate">
                {recipe.name}（{servings}人份）
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleVoiceCommandListening}
                className={`px-2.5 h-9 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer border ${
                  voiceCmdListening
                    ? 'bg-[#91A982] text-white border-[#91A982]'
                    : 'bg-white text-[#5C6657] border-[#E8EFE3]'
                }`}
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
                className="w-9 h-9 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="h-[3px] w-full bg-[#E8EFE3]">
            <div
              className="h-full bg-[#91A982] transition-all duration-300"
              style={{ width: `${((currentStepIdx + 1) / recipe.steps.length) * 100}%` }}
            />
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col justify-between gap-4 no-scrollbar">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <ChefMascot mood={isSpeaking ? 'cheer' : 'happy'} size={42} />
                <div className="flex-1 px-3 py-2 rounded-[16px] bg-white border border-[#E8EFE3] text-[12px] font-medium text-[#5C6657]">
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

              <div className="bg-white rounded-[22px] border border-[#E8EFE3] p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="zf-num text-xs font-bold text-[#5B7350]">
                    STEP {String(currentStep.stepNumber).padStart(2, '0')}
                  </div>
                  <span
                    className={`text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${
                      completedSteps.includes(currentStep.stepNumber)
                        ? 'bg-[#E8EFE3] text-[#5B7350]'
                        : 'bg-[#FDF1E8] text-[#C8643B]'
                    }`}
                  >
                    {completedSteps.includes(currentStep.stepNumber) ? '已完成' : '当前进行中'}
                  </span>
                </div>

                <h3 className="text-[18px] font-bold text-[#42483F] leading-snug">
                  {currentStep.title}
                </h3>
                <p className="text-[15.5px] text-[#5C6657] leading-relaxed">{currentStep.detail}</p>

                {currentStep.warning && (
                  <div className="p-3 rounded-[14px] bg-[#FCECE8] border border-[#D96B52]/40 text-[#B84A32] flex items-start gap-2">
                    <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="text-xs font-bold leading-relaxed">
                      安全风险提醒：{currentStep.warning}
                    </div>
                  </div>
                )}

                {currentStep.tip && (
                  <div className="p-3 rounded-[14px] bg-[#F7EFE8]/85 border-l-[3px] border-[#E99A68] text-xs text-[#687063] leading-relaxed">
                    <strong className="text-[#42483F]">贴士：</strong>
                    {currentStep.tip}
                  </div>
                )}
              </div>

              {/* 自动标记完成的步骤倒计时器 */}
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-[14px] bg-[#E8EFE3] text-[#5B7350] flex items-center justify-center">
                    <Timer className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold text-[#8A9185]">步骤自动倒计时</div>
                    <div
                      className={`zf-num text-xl font-bold leading-tight mt-0.5 ${
                        timerSec === 0 ? 'text-[#5B7350]' : 'text-[#42483F]'
                      }`}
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
                    className="w-10 h-10 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={timerRunning ? handlePauseTimer : handleStartVoiceTimer}
                    className={`px-4 h-10 rounded-full text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                      timerRunning
                        ? 'bg-[#FCECE8] text-[#C8643B] border border-[#D96B52]/40'
                        : 'bg-[#91A982] text-white'
                    }`}
                  >
                    {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{timerRunning ? '暂停计时' : '开始自动计时'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="shrink-0 p-4 pb-safe bg-[#FAFAF6] border-t border-[#E8EFE3] space-y-2.5">
            <button
              type="button"
              onClick={() => (isSpeaking ? stopSpeech() : speakStep(currentStepIdx))}
              className={`w-full py-3 rounded-full text-sm font-bold flex items-center justify-center gap-2 cursor-pointer border ${
                isSpeaking
                  ? 'bg-[#FDF1E8] border-[#E99A68] text-[#C8643B]'
                  : 'bg-[#E8EFE3] border-[#91A982]/40 text-[#42483F]'
              }`}
            >
              {isSpeaking ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
              <span>{isSpeaking ? '停止朗读' : '朗读本步'}</span>
            </button>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={currentStepIdx === 0}
                onClick={() => handleGoStep(currentStepIdx - 1, { autoSpeak: true })}
                className="py-3.5 rounded-full bg-white border border-[#E8EFE3] text-[#42483F] text-sm font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-5 h-5" />
                <span>上一步</span>
              </button>

              {currentStepIdx < recipe.steps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    markStepCompleted(currentStep.stepNumber);
                    handleGoStep(currentStepIdx + 1, { autoSpeak: true });
                  }}
                  className="py-3.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <span>下一步</span>
                  <ChevronRight className="w-5 h-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinishDish}
                  className="py-3.5 rounded-full bg-[#E99A68] hover:bg-[#e18d58] text-white text-sm font-bold flex items-center justify-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  <span>完成出锅打卡</span>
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
