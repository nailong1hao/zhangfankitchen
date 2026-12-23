import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hand,
  Heart,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  Star,
  Timer,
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
import { setNativeScreenOrientation, speakText, stopSpeaking } from '../services/appUpdater';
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

  // 步骤倒计时器（归零自动标记完成并语音播报推进）
  const [timerSec, setTimerSec] = useState<number>(recipe.steps[0]?.durationSec ?? 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerZeroSeq, setTimerZeroSeq] = useState(0);

  // 语音指令识别（开始计时 / 暂停计时 / 下一步 / 上一步 / 重播）
  const [voiceCmdListening, setVoiceCmdListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const voiceRetryCountRef = useRef(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  // 播报期间及结束后 800ms 冷却期内忽略语音指令，避免设备外放 TTS 自触发
  const ttsActiveRef = useRef(false);
  const ttsCooldownUntilRef = useRef(0);
  const ttsSeqRef = useRef(0);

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

  // 同步原生屏幕横竖屏方向（退出横屏或卸载时自动恢复自由旋转）
  useEffect(() => {
    void setNativeScreenOrientation(isLandscapeMode ? 'landscape' : 'auto');
    return () => {
      if (isLandscapeMode) {
        void setNativeScreenOrientation('auto');
      }
    };
  }, [isLandscapeMode]);

  const defaultServingsRef = useRef(profile.defaultServings);
  defaultServingsRef.current = profile.defaultServings;
  const setGestureEnabledRef = useRef(setGestureEnabled);
  setGestureEnabledRef.current = setGestureEnabled;

  // 切换食谱或初始份数时重置份数、步骤与计时状态
  useEffect(() => {
    if (recipe?.id) {
      const nextServings = clampServings(
        initialServings ?? defaultServingsRef.current ?? recipe.baseServings
      );
      setServings(nextServings);
      setServingsDraft(String(nextServings));
      recordRecipeView(recipe.id);
      setCurrentStepIdx(0);
      setCompletedSteps([]);
      setTimerRunning(false);
      setTimerSec(recipe.steps[0]?.durationSec ?? 60);
      checkedInRef.current = false;
    }
  }, [recipe?.id, recipe?.baseServings, recipe?.steps, initialServings, recordRecipeView]);

  // 卸载清理：退出教学页自动关闭手势状态、语音播报、语音识别与自动推进定时器
  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.stop();
        } catch {
          // 忽略
        }
      }
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
      setGestureEnabledRef.current(false);
      ttsSeqRef.current += 1;
      ttsActiveRef.current = false;
      void stopSpeaking();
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
    ttsSeqRef.current += 1;
    const wasActive = ttsActiveRef.current;
    ttsActiveRef.current = false;
    if (wasActive) {
      ttsCooldownUntilRef.current = Date.now() + 800;
    }
    setIsSpeaking(false);
    void stopSpeaking();
  }, []);

  const speakUtterance = useCallback((text: string) => {
    const seq = ++ttsSeqRef.current;
    ttsActiveRef.current = true;
    setIsSpeaking(true);
    void speakText(text, {
      rate: 0.98,
      onStart: () => {
        if (seq !== ttsSeqRef.current) return;
        ttsActiveRef.current = true;
        setIsSpeaking(true);
      },
      onEnd: () => {
        if (seq !== ttsSeqRef.current) return;
        ttsActiveRef.current = false;
        ttsCooldownUntilRef.current = Date.now() + 800;
        setIsSpeaking(false);
      },
    }).catch(() => {
      if (seq !== ttsSeqRef.current) return;
      ttsActiveRef.current = false;
      ttsCooldownUntilRef.current = Date.now() + 800;
      setIsSpeaking(false);
    });
  }, []);

  const speakStep = useCallback(
    (stepIndex: number) => {
      const step = recipe.steps[stepIndex];
      if (!step) return;
      const warnText = step.warning ? ` 注意，${step.warning}` : '';
      const tipText = step.tip ? ` ${step.tip}` : '';
      const fullText = `第${step.stepNumber}步，${step.title}。${step.detail}${warnText}${tipText}`;
      speakUtterance(fullText);
    },
    [recipe.steps, speakUtterance]
  );

  const handleFinishDish = useCallback(() => {
    clearAutoAdvance();
    stopSpeech();
    setTimerRunning(false);
    setVoiceGuideOpen(false);
    setCompletedSteps(recipe.steps.map((s) => s.stepNumber));

    if (!checkedInRef.current) {
      checkedInRef.current = true;
      void addCheckIn({
        recipeId: recipe.id,
        recipeName: recipe.name,
        art: recipe.art,
        note: `按 ${servings} 人份完成「${recipe.name}」，全程免触屏语音与隔空手势跟做。`,
        moodId: selectedMoodId,
      }).catch(() => {
        checkedInRef.current = false;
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
    const minHint = effectiveSec >= 60 ? `${Math.round(effectiveSec / 60)}分钟` : `${effectiveSec}秒`;
    speakUtterance(`开始第${step.stepNumber}步倒计时，${minHint}`);
    showToast(`第 ${step.stepNumber} 步计时已开启（${formatTimer(effectiveSec)}）`, 'info');
  }, [clearAutoAdvance, recipe.steps, currentStepIdx, timerSec, speakUtterance, showToast]);

  const handlePauseTimer = useCallback(() => {
    clearAutoAdvance();
    setTimerRunning(false);
    showToast('已暂停本步倒计时', 'info');
  }, [clearAutoAdvance, showToast]);

  // 步骤倒计时器每秒递减（纯更新函数，不在 setState updater 内触发副作用）
  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = window.setInterval(() => {
      setTimerSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // 计时归零后统一停止计时并派发 timerZeroSeq 信号（StrictMode 安全）
  useEffect(() => {
    if (timerRunning && timerSec === 0) {
      setTimerRunning(false);
      setTimerZeroSeq((seq) => seq + 1);
    }
  }, [timerRunning, timerSec]);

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
      speakUtterance(`第${step.stepNumber}步做好啦，${recipe.name}可以出锅了`);
      showToast(`第 ${step.stepNumber} 步已完成，全部步骤大功告成！`, 'success');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        handleFinishDish();
      }, 1200);
    } else {
      const nextStepIdx = currentStepIdx + 1;
      speakUtterance(`第${step.stepNumber}步完成，准备进入下一步`);
      showToast(`第 ${step.stepNumber} 步已自动标记完成，即将进入第 ${nextStepIdx + 1} 步`, 'success');
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        setCurrentStepIdx(nextStepIdx);
        setTimerSec(recipe.steps[nextStepIdx]?.durationSec ?? 60);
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
    if (ttsActiveRef.current || Date.now() < ttsCooldownUntilRef.current) return;
    const text = rawTranscript.replace(/\s+/g, '');
    if (!text) return;

    // 先匹配暂停/停止，避免“暂停倒计时”“停止倒计时”误命中开始计时
    if (/(暂停|停止)(倒)?计时|暂停/.test(text)) {
      handlePauseTimer();
    } else if (/(开始|启动)(倒)?计时|开始定时|倒计时/.test(text)) {
      handleStartVoiceTimer();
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
      voiceRetryCountRef.current = 0;
      setVoiceCmdListening(false);
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
        try {
          rec.stop();
        } catch {
          // 忽略
        }
      }
      showToast('已关闭语音指令监听', 'info');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast('当前浏览器不支持语音识别，可直接使用底部按钮控制步骤与计时', 'info');
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = 'zh-CN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onstart = () => {
        if (recognitionRef.current !== recognition) return;
        setVoiceCmdListening(true);
      };
      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (recognitionRef.current !== recognition) return;
        voiceRetryCountRef.current = 0;
        if (ttsActiveRef.current || Date.now() < ttsCooldownUntilRef.current) {
          return;
        }
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result && result.isFinal && result[0]?.transcript) {
            voiceCommandHandlerRef.current(result[0].transcript);
          }
        }
      };
      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (recognitionRef.current !== recognition) return;
        const fatalErrors = new Set([
          'not-allowed',
          'service-not-allowed',
          'audio-capture',
          'network',
          'aborted',
          'language-not-supported',
        ]);
        if (fatalErrors.has(event.error)) {
          shouldKeepListeningRef.current = false;
          setVoiceCmdListening(false);
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            showToast('麦克风权限未开启，可直接使用底部按钮控制步骤与计时', 'info');
          } else {
            showToast('语音识别暂不可用，已暂停监听，请使用底部按钮控制', 'info');
          }
        }
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        if (shouldKeepListeningRef.current && voiceRetryCountRef.current < 3) {
          voiceRetryCountRef.current += 1;
          try {
            recognition.start();
          } catch {
            shouldKeepListeningRef.current = false;
            setVoiceCmdListening(false);
          }
        } else {
          shouldKeepListeningRef.current = false;
          setVoiceCmdListening(false);
        }
      };

      shouldKeepListeningRef.current = true;
      voiceRetryCountRef.current = 0;
      recognitionRef.current = recognition;
      recognition.start();
      showToast('语音指令已开启：可说“开始计时 / 暂停计时 / 下一步 / 上一步 / 重播”', 'success');
    } catch {
      shouldKeepListeningRef.current = false;
      setVoiceCmdListening(false);
      showToast('语音识别启动受限，可直接使用底部按钮控制步骤与计时', 'info');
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
      next ? '已开启隔空手势控播' : '已关闭隔空手势控播',
      next ? 'success' : 'info'
    );
  }, [gestureEnabled, setGestureEnabled, showToast]);

  const handleEnterLandscapeGestureMode = useCallback(() => {
    if (!gestureEnabled) {
      setGestureEnabled(true);
    }
    setIsLandscapeMode(true);
    showToast('已进入横屏隔空手势跟做：张掌暂停、握拳继续、左右挥手快进/后退 10 秒、食指上指/拇指朝下调音量', 'success');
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
    const scaledGramHint = ing.gramHint
      ? Math.abs(scaleFactor - 1) < 0.001
        ? ing.gramHint
        : `约 ${stdText}（${friendlyText}）`
      : undefined;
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
          gramHint={scaledGramHint}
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

  // 统一组件树：横/竖屏切换复用同一 CookingVideoStage 实例，不卸载摄像头与播放状态
  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
      {isLandscapeMode ? (
        <header className="shrink-0 px-2.5 py-1.5 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsLandscapeMode(false)}
              aria-label="退出横屏"
              className="px-2 py-1 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span>返回竖屏</span>
            </button>
            <h1 className="text-[13px] font-bold text-[#42483F] min-w-0 flex-1 truncate">
              {recipe.name}
            </h1>
            <span className="zf-num text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] shrink-0 whitespace-nowrap">
              {completedSteps.length}/{recipe.steps.length} 步
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleVoiceCommandListening}
              className={`px-2 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer border ${
                voiceCmdListening
                  ? 'bg-[#91A982] text-white border-[#91A982]'
                  : 'bg-white text-[#5C6657] border-[#E8EFE3]'
              }`}
            >
              {voiceCmdListening ? <Mic className="w-3 h-3 animate-pulse shrink-0" /> : <MicOff className="w-3 h-3 shrink-0" />}
              <span>{voiceCmdListening ? '监听中' : '语音'}</span>
            </button>
            <button
              type="button"
              onClick={handleFinishDish}
              className="px-2.5 py-1 rounded-full bg-[#E99A68] hover:bg-[#df8c56] text-white text-[10.5px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
            >
              完成出锅
            </button>
          </div>
        </header>
      ) : (
        /* 统一二级页顶栏（单一标准 ChevronLeft 返回按钮） */
        <SubPageHeader
          title={recipe.name}
          onBack={goBack}
          rightSlot={
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleEnterLandscapeGestureMode}
                aria-label="横屏隔空手势跟做"
                title="开启横屏隔空手势跟做"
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
                onClick={() => void toggleLike('recipes', recipe.id).catch(() => {})}
                className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                  liked ? 'bg-[#FDF0EA] text-[#E99A68]' : 'bg-[#E8EFE3]/85 text-[#5C6657]'
                }`}
              >
                <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                aria-label="收藏食谱"
                onClick={() => void toggleFavorite('recipes', recipe.id).catch(() => {})}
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
      )}

      {/* 主内容容器（横屏全高无滚动，竖屏正常滚动；CookingVideoStage 始终保持在固定子节点位） */}
      <div
        className={
          isLandscapeMode
            ? 'flex-1 min-h-0 p-2 overflow-hidden flex flex-col'
            : 'flex-1 overflow-y-auto px-4 pt-3 pb-6 space-y-4 no-scrollbar'
        }
      >
        {/* 真视频横屏 + 隔空手势教学舞台（单一常驻实例） */}
        <div className={isLandscapeMode ? 'flex-1 min-h-0 h-full' : ''}>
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

        {!isLandscapeMode ? (
          <>
            {/* 紧凑单行菜谱信息 + 用餐人数调节器 */}
            <section className="bg-white rounded-[18px] border border-[#E8EFE3] px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-[0_2px_10px_rgba(66,72,63,0.03)]">
              <div className="zf-num text-[12px] font-semibold text-[#5C6657] truncate">
                {recipe.cookTime}分钟 · {recipe.difficulty} · {recipe.calories}千卡
              </div>

              <div className="flex items-center gap-1 shrink-0 bg-[#FAFAF6] border border-[#E8EFE3] rounded-full p-0.5">
                <button
                  type="button"
                  aria-label="减少人数"
                  disabled={servings <= MIN_SERVINGS}
                  onClick={() => updateServings(servings - 1)}
                  className="w-6 h-6 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] disabled:opacity-40 text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <div className="inline-flex items-center px-0.5">
                  <input
                    type="number"
                    inputMode="numeric"
                    aria-label="用餐人数（1至8人）"
                    min={MIN_SERVINGS}
                    max={MAX_SERVINGS}
                    value={servingsDraft}
                    onChange={(e) => handleServingsInputChange(e.target.value)}
                    onBlur={handleServingsInputBlur}
                    className="zf-num w-6 text-center text-[12.5px] font-bold text-[#5B7350] bg-transparent focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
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
            </section>

            {/* 用料清单 */}
            <section className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-3 shadow-[0_2px_10px_rgba(66,72,63,0.03)]">
              <div className="pb-2 border-b border-[#E8EFE3]">
                <h2 className="zf-num text-[14.5px] font-bold text-[#42483F]">
                  用料 · {servings}人份
                </h2>
              </div>

              <div>
                <div className="text-[11.5px] font-bold text-[#687063] mb-1">主料</div>
                <div>{mainIngredients.map(renderIngredientRow)}</div>
              </div>

              {seasoningIngredients.length > 0 && (
                <div className="pt-1 space-y-2">
                  <div className="text-[11.5px] font-bold text-[#A45D41]">调料</div>
                  <SeasoningSpoonGuideCard defaultExpanded={false} />
                  <div>{seasoningIngredients.map(renderIngredientRow)}</div>
                </div>
              )}
            </section>

            {/* 分步教学 */}
            <section className="space-y-2.5 pb-2">
              <div className="pb-1.5 border-b border-[#E8EFE3]">
                <h2 className="zf-num text-[14.5px] font-bold text-[#42483F]">
                  步骤 · {recipe.steps.length}步
                </h2>
              </div>

              <div className="space-y-2">
                {recipe.steps.map((step, idx) => {
                  const done = completedSteps.includes(step.stepNumber);
                  const isActive = idx === currentStepIdx;
                  const stepCode = String(step.stepNumber).padStart(2, '0');

                  return (
                    <div
                      key={step.stepNumber}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleGoStep(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleGoStep(idx);
                        }
                      }}
                      className={`bg-white rounded-[18px] p-3.5 space-y-2 border transition-all cursor-pointer shadow-[0_2px_8px_rgba(66,72,63,0.03)] ${
                        done
                          ? 'border-[#91A982]/70 bg-[#F4F8F1]'
                          : isActive
                            ? 'border-[#E99A68] ring-2 ring-[#E99A68]/15'
                            : 'border-[#E8EFE3]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`zf-num w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-[#91A982] text-white'
                                : isActive
                                  ? 'bg-[#E99A68] text-white'
                                  : 'bg-[#E8EFE3] text-[#5B7350]'
                            }`}
                          >
                            {stepCode}
                          </span>
                          <h3 className="text-[13.5px] font-bold text-[#42483F] leading-snug">
                            {step.title}
                          </h3>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {step.durationSec && (
                            <span className="zf-num text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]">
                              {Math.max(1, Math.round(step.durationSec / 60))}分钟
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openVoiceGuideAt(idx);
                            }}
                            aria-label={`朗读第${step.stepNumber}步`}
                            className="w-7 h-7 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] flex items-center justify-center cursor-pointer transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <p className="text-[12.5px] leading-relaxed text-[#5C6657]">{step.detail}</p>

                      {step.warning && (
                        <div className="px-2.5 py-1.5 rounded-[12px] bg-[#FCECE8] border border-[#D96B52]/35 text-[#B84A32] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <div className="text-[11px] leading-snug">
                            <strong>注意：</strong>
                            {step.warning}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          </>
        ) : null}
      </div>

      {/* 底部主操作栏（竖屏可见：计时 / 大字语音 / 完成打卡） */}
      {!isLandscapeMode ? (
        <div className="shrink-0 px-4 py-2.5 pb-safe bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3] grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={timerRunning ? handlePauseTimer : handleStartVoiceTimer}
            className="h-10 px-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[12px] font-bold shadow-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            {timerRunning ? <Pause className="w-3.5 h-3.5 shrink-0" /> : <Timer className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate zf-num">
              {timerRunning ? `${formatTimer(timerSec)} 暂停` : '计时'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openVoiceGuideAt(currentStepIdx)}
            className="h-10 px-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#5B7350] shrink-0" />
            <span className="whitespace-nowrap">大字语音</span>
          </button>

          <button
            type="button"
            onClick={handleFinishDish}
            className="h-10 px-2.5 rounded-full bg-[#E99A68] hover:bg-[#e18d58] text-white text-[12px] font-bold shadow-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="whitespace-nowrap">完成打卡</span>
          </button>
        </div>
      ) : null}

      {/* 免触屏语音引导全屏聚焦模式 */}
      {!isLandscapeMode && voiceGuideOpen && currentStep && (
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
              style={{ width: `${((currentStepIdx + 1) / Math.max(1, recipe.steps.length)) * 100}%` }}
            />
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col justify-between gap-4 no-scrollbar">
            <div className="space-y-4">
              <div className="bg-white rounded-[22px] border border-[#E8EFE3] p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="zf-num text-xs font-bold text-[#5B7350]">
                    第 {String(currentStep.stepNumber).padStart(2, '0')} 步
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
