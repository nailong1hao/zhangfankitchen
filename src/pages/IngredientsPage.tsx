import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Mic,
  MicOff,
  Pencil,
  Plus,
  Refrigerator,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingBasket,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { COMMON_UNIT_OPTIONS, inferIngredientCategory } from '../data/mockData';
import { IngredientRecipeModal } from '../components/kitchen/IngredientRecipeModal';
import type { FridgeItem, Ingredient, IngredientCategory } from '../types';

const CATEGORIES: Array<'全部' | IngredientCategory> = ['全部', '鲜蔬', '肉蛋', '水产', '主食', '调料'];
const ALL_INGREDIENT_CATEGORIES: IngredientCategory[] = ['鲜蔬', '肉蛋', '水产', '主食', '调料'];
const SHELF_QUICK_TICKS = [1, 3, 7, 14, 30] as const;
const LIBRARY_PAGE_SIZE = 48;

const CATEGORY_EMOJI_MAP: Record<IngredientCategory, string> = {
  鲜蔬: '🥬',
  肉蛋: '🥩',
  水产: '🐟',
  主食: '🍚',
  调料: '🫙',
};

// 动态本地日期工具（彻底杜绝硬编码日期）
function formatLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayIsoDate(): string {
  return formatLocalIsoDate(new Date());
}

function getDaysAgoIsoDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalIsoDate(d);
}

function computeRemainingDaysFromProdDate(prodDateStr: string, shelfLifeDays: number): number {
  if (!prodDateStr) return Math.max(1, shelfLifeDays);
  const parts = prodDateStr.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.max(1, shelfLifeDays);
  }
  const prod = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const passed = Math.max(0, Math.floor((today.getTime() - prod.getTime()) / (1000 * 3600 * 24)));
  return Math.max(1, shelfLifeDays - passed);
}

// Web Speech API 轻量类型声明（兼容无 DOM 语音类型环境）
interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructorLike | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructorLike;
    webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface ParsedVoiceDraft {
  id: string;
  name: string;
  category: IngredientCategory;
  emoji: string;
  remainingDays: number;
  unitTag?: string;
  inputType: 'fresh' | 'seasoning';
}

const VOICE_EXAMPLE_PHRASES: string[] = [
  '买了两根黄瓜和一盒鸡蛋',
  '刚买了三个番茄、一把菠菜和一块鸡胸肉',
  '买了一袋燕麦片和一瓶生抽',
  '买了两条鲈鱼放两天',
];

const SCAN_AND_PHOTO_PRESETS: Array<{
  mode: 'photo' | 'scan';
  label: string;
  name: string;
  unitTag?: string;
  remainingDays: number;
  inputType: 'fresh' | 'seasoning';
  daysAgo?: number;
  shelfLifeDays?: number;
}> = [
  {
    mode: 'photo',
    label: '拍照识别：新鲜牛油果',
    name: '牛油果',
    unitTag: '2 个',
    remainingDays: 4,
    inputType: 'fresh',
  },
  {
    mode: 'photo',
    label: '拍照识别：鲜嫩西兰花',
    name: '西兰花',
    unitTag: '1 份',
    remainingDays: 4,
    inputType: 'fresh',
  },
  {
    mode: 'photo',
    label: '拍照识别：新鲜鲈鱼',
    name: '鲈鱼',
    unitTag: '1 条',
    remainingDays: 2,
    inputType: 'fresh',
  },
  {
    mode: 'scan',
    label: '条码识别：有机生抽 500ml',
    name: '生抽',
    unitTag: '1 瓶',
    remainingDays: 165,
    inputType: 'seasoning',
    daysAgo: 15,
    shelfLifeDays: 180,
  },
  {
    mode: 'scan',
    label: '条码识别：即食燕麦片',
    name: '燕麦片',
    unitTag: '1 袋',
    remainingDays: 80,
    inputType: 'seasoning',
    daysAgo: 10,
    shelfLifeDays: 90,
  },
];

function chineseNumToText(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return trimmed;
  if (trimmed === '半') return '半';
  const map: Record<string, number> = {
    一: 1,
    二: 2,
    两: 2,
    俩: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
  };
  if (trimmed in map) return String(map[trimmed]);
  if (trimmed.startsWith('十') && trimmed.length === 2 && trimmed[1] in map) {
    return String(10 + map[trimmed[1]]);
  }
  return trimmed;
}

function normalizeSpokenUnit(rawUnit: string): string {
  const unitMap: Record<string, string> = {
    颗: '个',
    只: '个',
    朵: '个',
    包: '袋',
    g: '克',
    G: '克',
  };
  return unitMap[rawUnit] ?? rawUnit;
}

function parseVoiceTranscriptToDrafts(
  transcript: string,
  catalog: Ingredient[]
): ParsedVoiceDraft[] {
  const cleanedSentence = transcript
    .trim()
    .replace(/[“”"'《》【】]/g, '')
    .replace(
      /^(?:我刚才|我刚|刚才|刚|今天|刚刚)?(?:买了|买回来|买回|放进冰箱|存入|帮我记一下|记一下|冰箱里还有|家里还有|还有|加一个|添加)/g,
      ''
    )
    .trim();

  if (!cleanedSentence) return [];

  const segments = cleanedSentence
    .split(/(?:[，,、。；;\n]+|以及|还有|再加|加上|和|跟)/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const results: ParsedVoiceDraft[] = [];
  const seenNames = new Set<string>();

  segments.forEach((seg, idx) => {
    let working = seg
      .replace(/^(?:又|还|再)?(?:买了|买回来|买回|放进|存入|加)/, '')
      .trim();

    // 提取口语保质期，如 "放两天" / "放3天" / "保质期7天"
    let explicitDays: number | null = null;
    const daysMatch = working.match(/(?:放|存|保质期|保鲜)\s*(\d+|[一二两三四五六七八九十]+)\s*天/);
    if (daysMatch) {
      const parsedNum = Number(chineseNumToText(daysMatch[1]));
      if (!Number.isNaN(parsedNum) && parsedNum > 0) {
        explicitDays = Math.min(365, Math.max(1, Math.round(parsedNum)));
      }
      working = working.replace(daysMatch[0], '').trim();
    }

    // 提取轻量份量单位，如 "两根" / "一盒" / "2个"
    let unitTag: string | undefined;
    const qtyMatch = working.match(
      /(\d+(?:\.\d+)?|[一二两俩三四五六七八九十半]+)\s*(份|个|颗|只|朵|根|把|块|盒|袋|包|瓶|斤|克|g|G|条|罐)/
    );
    if (qtyMatch) {
      const countStr = chineseNumToText(qtyMatch[1]);
      const unitStr = normalizeSpokenUnit(qtyMatch[2]);
      unitTag = `${countStr} ${unitStr}`;
      working = working.replace(qtyMatch[0], '').trim();
    }

    // 清理修饰词
    let name = working
      .replace(/^(?:新鲜|鲜嫩|有机|散装|盒装|袋装|一点|一些|点|些|的)+/, '')
      .replace(/(?:吧|呀|啊|哦|呢|的)$/, '')
      .trim();

    if (!name) return;

    // 优先尝试匹配食材大全中的标准名
    const exactCatalog = catalog.find((item) => item.name === name);
    const fuzzyCatalog =
      exactCatalog ??
      catalog.find((item) => name.includes(item.name) && item.name.length >= 2);
    if (fuzzyCatalog) {
      name = fuzzyCatalog.name;
    }

    if (seenNames.has(name)) return;
    seenNames.add(name);

    const inferred = inferIngredientCategory(name);
    const inputType: 'fresh' | 'seasoning' = inferred.category === '调料' ? 'seasoning' : 'fresh';
    const defaultDays =
      inputType === 'seasoning'
        ? inferred.defaultShelfDays
        : Math.min(30, Math.max(1, inferred.defaultShelfDays || 7));

    results.push({
      id: `voice-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      category: inferred.category,
      emoji: inferred.emoji,
      remainingDays: explicitDays ?? defaultDays,
      unitTag,
      inputType,
    });
  });

  return results;
}

export const IngredientsPage: React.FC = () => {
  const {
    uiStyleId,
    fridgeItems,
    ingredients,
    recipes,
    basketNames,
    toggleBasketItem,
    clearBasket,
    addFridgeItem,
    updateFridgeItem,
    removeFridgeItem,
    addCustomIngredient,
    navigate,
    openRecipesByIngredient,
    switchTab,
    showToast,
  } = useApp();

  const isModernStyle = uiStyleId === 'modern';

  // 顶部双 Tab：我的食材（我的冰箱） | 食材大全
  const [activeSubTab, setActiveSubTab] = useState<'fridge' | 'library'>('fridge');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'全部' | IngredientCategory>('全部');
  const [onlyExpiring, setOnlyExpiring] = useState(false);
  const [visibleLibraryCount, setVisibleLibraryCount] = useState(LIBRARY_PAGE_SIZE);

  // 半屏食谱快查弹窗
  const [recipeModalItem, setRecipeModalItem] = useState<{
    name: string;
    emoji?: string;
    category?: IngredientCategory;
    nutritionHint?: string;
  } | null>(null);

  // 菜篮子快捷管理抽屉
  const [showBasketDrawer, setShowBasketDrawer] = useState(false);

  // 保质期滑动条编辑抽屉
  const [editingItem, setEditingItem] = useState<FridgeItem | null>(null);
  const [editDays, setEditDays] = useState(7);
  const [editUseDateMode, setEditUseDateMode] = useState(false);
  const [editProdDate, setEditProdDate] = useState(() => getTodayIsoDate());
  const [editShelfLife, setEditShelfLife] = useState(180);
  const [editUnitTag, setEditUnitTag] = useState('');
  const [showEditUnitPicker, setShowEditUnitPicker] = useState(false);

  // 语音/快速录入抽屉
  const [showAddModal, setShowAddModal] = useState(false);
  const [entryTab, setEntryTab] = useState<'voice' | 'photo' | 'scan'>('voice');
  const [addName, setAddName] = useState('');
  const [addCategory, setAddCategory] = useState<IngredientCategory>('鲜蔬');
  const [addEmoji, setAddEmoji] = useState('🥬');
  const [categoryManualOverride, setCategoryManualOverride] = useState(false);
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [daysManualOverride, setDaysManualOverride] = useState(false);
  const [addUnit, setAddUnit] = useState('');
  const [addUnitCount, setAddUnitCount] = useState('1');
  const [addInputType, setAddInputType] = useState<'fresh' | 'seasoning'>('fresh');
  const [addRemainingDays, setAddRemainingDays] = useState(7);
  const [addProdDate, setAddProdDate] = useState(() => getTodayIsoDate());
  const [addShelfLife, setAddShelfLife] = useState(180);
  const [simulatingMode, setSimulatingMode] = useState<'photo' | 'scan' | null>(null);
  const [simCounter, setSimCounter] = useState(0);

  // 语音识别状态
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const simVoiceTimerRef = useRef<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatusText, setVoiceStatusText] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceDrafts, setVoiceDrafts] = useState<ParsedVoiceDraft[]>([]);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // 食材大全：自定义添加食材弹窗
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<IngredientCategory>('鲜蔬');
  const [customEmoji, setCustomEmoji] = useState('🥬');
  const [customCategoryOverride, setCustomCategoryOverride] = useState(false);
  const [showCustomCategoryPicker, setShowCustomCategoryPicker] = useState(false);
  const [customNutritionHint, setCustomNutritionHint] = useState('');
  const [customAlsoAddFridge, setCustomAlsoAddFridge] = useState(true);

  // 清理语音资源
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // 忽略停止异常
        }
      }
      if (simVoiceTimerRef.current) {
        window.clearTimeout(simVoiceTimerRef.current);
      }
    };
  }, []);

  // 切换筛选条件时重置食材大全分批展示条数
  useEffect(() => {
    setVisibleLibraryCount(LIBRARY_PAGE_SIZE);
  }, [searchQuery, selectedCategory, activeSubTab]);

  // 输入食材名称时，实时由系统自动归类 + 匹配默认保质期
  useEffect(() => {
    const clean = addName.trim();
    if (!clean) return;
    const inferred = inferIngredientCategory(clean);
    if (!categoryManualOverride) {
      setAddCategory(inferred.category);
      setAddEmoji(inferred.emoji);
    }
    if (!daysManualOverride) {
      if (inferred.category === '调料') {
        setAddInputType('seasoning');
        setAddShelfLife(Math.max(30, inferred.defaultShelfDays));
        setAddRemainingDays(Math.min(30, Math.max(1, inferred.defaultShelfDays)));
      } else {
        setAddInputType('fresh');
        setAddRemainingDays(Math.min(30, Math.max(1, inferred.defaultShelfDays || 7)));
      }
    }
  }, [addName, categoryManualOverride, daysManualOverride]);

  // 自定义食材名称输入时自动归类
  useEffect(() => {
    const clean = customName.trim();
    if (!clean || customCategoryOverride) return;
    const inferred = inferIngredientCategory(clean);
    setCustomCategory(inferred.category);
    setCustomEmoji(inferred.emoji);
  }, [customName, customCategoryOverride]);

  const expiringItems = useMemo(
    () => fridgeItems.filter((item) => item.remainingDays <= 2),
    [fridgeItems]
  );

  const fridgeNameSet = useMemo(
    () => new Set(fridgeItems.map((item) => item.name)),
    [fridgeItems]
  );

  const recipeCountMap = useMemo(() => {
    const map = new Map<string, number>();
    ingredients.forEach((ing) => {
      const idSet = new Set(ing.relatedRecipeIds);
      const count = recipes.filter(
        (r) =>
          idSet.has(r.id) ||
          r.ingredients.some((ri) => ri.name.includes(ing.name) || ing.name.includes(ri.name))
      ).length;
      map.set(ing.id, count);
    });
    return map;
  }, [ingredients, recipes]);

  const filteredFridgeItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...fridgeItems]
      .filter((item) => {
        if (onlyExpiring && item.remainingDays > 2) return false;
        if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
        if (q && !item.name.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.remainingDays - b.remainingDays);
  }, [fridgeItems, onlyExpiring, selectedCategory, searchQuery]);

  const filteredLibraryItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.nutritionHint.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ingredients, selectedCategory, searchQuery]);

  const displayedLibraryItems = useMemo(
    () => filteredLibraryItems.slice(0, visibleLibraryCount),
    [filteredLibraryItems, visibleLibraryCount]
  );

  const hasActiveFilter =
    searchQuery.trim().length > 0 || selectedCategory !== '全部' || onlyExpiring;

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('全部');
    setOnlyExpiring(false);
    setVisibleLibraryCount(LIBRARY_PAGE_SIZE);
  };

  const handleSwitchSubTab = (tab: 'fridge' | 'library') => {
    if (tab === activeSubTab) return;
    setActiveSubTab(tab);
    setOnlyExpiring(false);
    setSelectedCategory('全部');
    setSearchQuery('');
    setVisibleLibraryCount(LIBRARY_PAGE_SIZE);
  };

  const handleToggleCategory = (cat: '全部' | IngredientCategory) => {
    if (cat === '全部') {
      setSelectedCategory('全部');
      return;
    }
    setSelectedCategory((prev) => (prev === cat ? '全部' : cat));
  };

  // 打开编辑弹窗（保质期滑动条）
  const openEditModal = (item: FridgeItem) => {
    setEditingItem(item);
    const isLongSeasoning = item.inputType === 'seasoning' || item.remainingDays > 30;
    setEditUseDateMode(isLongSeasoning);
    setEditDays(Math.min(30, Math.max(1, item.remainingDays || 1)));
    setEditProdDate(item.productionDate || getTodayIsoDate());
    setEditShelfLife(item.shelfLifeDays || Math.max(30, item.remainingDays || 180));
    setEditUnitTag(item.quantity ?? '');
    setShowEditUnitPicker(false);
  };

  const computedEditSeasoningDays = useMemo(
    () => computeRemainingDaysFromProdDate(editProdDate, editShelfLife),
    [editProdDate, editShelfLife]
  );

  const handleSaveEdit = () => {
    if (!editingItem) return;
    const nextDays = editUseDateMode ? computedEditSeasoningDays : Math.max(0, editDays);
    updateFridgeItem(editingItem.id, {
      remainingDays: nextDays,
      inputType: editUseDateMode ? 'seasoning' : 'fresh',
      productionDate: editUseDateMode ? editProdDate : undefined,
      shelfLifeDays: editUseDateMode ? editShelfLife : undefined,
      quantity: editUnitTag.trim() || undefined,
    });
    setEditingItem(null);
  };

  // 停止语音监听
  const stopVoiceCapture = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // 忽略停止异常
      }
      recognitionRef.current = null;
    }
    if (simVoiceTimerRef.current) {
      window.clearTimeout(simVoiceTimerRef.current);
      simVoiceTimerRef.current = null;
    }
    setIsListening(false);
  };

  const closeAddModal = () => {
    stopVoiceCapture();
    setShowAddModal(false);
  };

  // 打开语音/快速录入抽屉（默认聚焦语音录入）
  const openAddModal = (initialTab: 'voice' | 'photo' | 'scan' = 'voice') => {
    stopVoiceCapture();
    setEntryTab(initialTab);
    setAddName('');
    setAddCategory('鲜蔬');
    setAddEmoji('🥬');
    setCategoryManualOverride(false);
    setShowCategoryPicker(false);
    setDaysManualOverride(false);
    setAddUnit('');
    setAddUnitCount('1');
    setAddInputType('fresh');
    setAddRemainingDays(7);
    setAddProdDate(getTodayIsoDate());
    setAddShelfLife(180);
    setVoiceTranscript('');
    setVoiceStatusText('');
    setVoiceDrafts([]);
    setSimulatingMode(null);
    setShowAddModal(true);
  };

  const applyParsedVoiceTranscript = (spokenText: string) => {
    setVoiceTranscript(spokenText);
    const parsed = parseVoiceTranscriptToDrafts(spokenText, ingredients);
    if (parsed.length === 0) {
      setVoiceDrafts([]);
      setVoiceStatusText('未识别到具体食材名称，可直接补充或点下方口语例句试试');
      return;
    }
    if (parsed.length === 1) {
      const only = parsed[0];
      setVoiceDrafts([]);
      setAddName(only.name);
      setAddCategory(only.category);
      setAddEmoji(only.emoji);
      setCategoryManualOverride(false);
      setDaysManualOverride(true);
      setAddInputType(only.inputType);
      setAddRemainingDays(Math.min(30, Math.max(1, only.remainingDays)));
      if (only.inputType === 'seasoning') {
        setAddShelfLife(Math.max(30, only.remainingDays));
        setAddProdDate(getTodayIsoDate());
      }
      if (only.unitTag) {
        const parts = only.unitTag.split(' ');
        if (parts.length === 2) {
          setAddUnitCount(parts[0]);
          setAddUnit(parts[1]);
        }
      } else {
        setAddUnit('');
      }
      setVoiceStatusText(`已自动解析「${only.name}」并归类为 ${only.category} ${only.emoji}`);
      showToast(`语音解析成功：${only.name}（${only.category}）`, 'success');
      return;
    }

    // 多个食材 -> 展示批量预览确认清单
    setVoiceDrafts(parsed);
    setVoiceStatusText(`一次识别出 ${parsed.length} 样食材，已全部自动归类`);
    showToast(`已识别 ${parsed.length} 样食材，确认即可一键存入`, 'success');
  };

  // 启动真实语音识别（不支持或未授权时无缝回退仿真）
  const handleStartVoiceCapture = () => {
    if (isListening) {
      stopVoiceCapture();
      setVoiceStatusText('已停止收音');
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      // 无原生语音能力时，平滑执行拟真语音波形 + 口语例句识别
      const phrase = VOICE_EXAMPLE_PHRASES[simCounter % VOICE_EXAMPLE_PHRASES.length];
      setSimCounter((c) => c + 1);
      setIsListening(true);
      setVoiceTranscript('');
      setVoiceStatusText('正在模拟收音（当前浏览器未提供原生语音 API）…');
      simVoiceTimerRef.current = window.setTimeout(() => {
        setIsListening(false);
        applyParsedVoiceTranscript(phrase);
      }, 1100);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = 'zh-CN';
      recognition.continuous = false;
      recognition.interimResults = true;
      let latestText = '';

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceStatusText('正在聆听… 试试说「买了两根黄瓜和一盒鸡蛋」');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        latestText = combined.trim();
        setVoiceTranscript(latestText);
      };

      recognition.onerror = () => {
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceStatusText('麦克风未授权或环境静音，已为你切换至快捷口语演示（也可直接点下方例句）');
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        if (latestText) {
          applyParsedVoiceTranscript(latestText);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceStatusText('语音启动受限，请直接点击下方口语例句体验自动解析');
    }
  };

  const handleVoiceExampleTap = (phrase: string) => {
    stopVoiceCapture();
    setIsListening(true);
    setVoiceTranscript(phrase);
    setVoiceStatusText('正在解析口语食材与自动归类…');
    simVoiceTimerRef.current = window.setTimeout(() => {
      setIsListening(false);
      applyParsedVoiceTranscript(phrase);
    }, 450);
  };

  const handleConfirmVoiceBatch = () => {
    if (voiceDrafts.length === 0) return;
    voiceDrafts.forEach((draft) => {
      const matchedCatalog = ingredients.find((i) => i.name === draft.name);
      addFridgeItem({
        ingredientId: matchedCatalog?.id,
        name: draft.name,
        category: draft.category,
        emoji: matchedCatalog?.emoji ?? draft.emoji,
        quantity: draft.unitTag,
        remainingDays: Math.max(1, draft.remainingDays),
        inputType: draft.inputType,
        productionDate: draft.inputType === 'seasoning' ? getTodayIsoDate() : undefined,
        shelfLifeDays: draft.inputType === 'seasoning' ? Math.max(30, draft.remainingDays) : undefined,
      });
    });
    showToast(`已一键存入 ${voiceDrafts.length} 样食材到我的食材`, 'success');
    closeAddModal();
  };

  const handlePhotoOrScanSimulate = (mode: 'photo' | 'scan', customPhotoHint?: string) => {
    setSimulatingMode(mode);
    const pool = SCAN_AND_PHOTO_PRESETS.filter((p) => p.mode === mode);
    const picked = pool[simCounter % pool.length];
    setSimCounter((c) => c + 1);

    window.setTimeout(() => {
      setSimulatingMode(null);
      const inferred = inferIngredientCategory(picked.name);
      setVoiceDrafts([]);
      setAddName(picked.name);
      setAddCategory(inferred.category);
      setAddEmoji(inferred.emoji);
      setCategoryManualOverride(false);
      setDaysManualOverride(true);
      setAddInputType(picked.inputType);
      setAddRemainingDays(Math.min(30, Math.max(1, picked.remainingDays)));
      if (picked.unitTag) {
        const parts = picked.unitTag.split(' ');
        if (parts.length === 2) {
          setAddUnitCount(parts[0]);
          setAddUnit(parts[1]);
        }
      } else {
        setAddUnit('');
      }
      if (picked.daysAgo !== undefined) {
        setAddProdDate(getDaysAgoIsoDate(picked.daysAgo));
      } else {
        setAddProdDate(getTodayIsoDate());
      }
      if (picked.shelfLifeDays) {
        setAddShelfLife(picked.shelfLifeDays);
      }
      showToast(customPhotoHint ? `${customPhotoHint} → ${picked.name}` : picked.label, 'success');
    }, 550);
  };

  const computedSeasoningRemaining = useMemo(
    () => computeRemainingDaysFromProdDate(addProdDate, addShelfLife),
    [addProdDate, addShelfLife]
  );

  const handleConfirmAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = addName.trim();
    if (!cleanName) {
      if (voiceDrafts.length > 0) {
        handleConfirmVoiceBatch();
        return;
      }
      showToast('请先语音说出或输入食材名称', 'warning');
      return;
    }

    const matchedCatalog = ingredients.find((i) => i.name === cleanName);
    const inferred = inferIngredientCategory(cleanName);
    const finalCategory = categoryManualOverride ? addCategory : inferred.category;
    const finalEmoji =
      matchedCatalog?.emoji ??
      (categoryManualOverride ? addEmoji : inferred.emoji) ??
      CATEGORY_EMOJI_MAP[finalCategory];
    const finalDays =
      addInputType === 'seasoning' ? computedSeasoningRemaining : Math.max(1, addRemainingDays);
    const optionalQuantity = addUnit ? `${addUnitCount} ${addUnit}` : undefined;

    addFridgeItem({
      ingredientId: matchedCatalog?.id,
      name: cleanName,
      category: finalCategory,
      emoji: finalEmoji,
      quantity: optionalQuantity,
      remainingDays: finalDays,
      inputType: addInputType,
      productionDate: addInputType === 'seasoning' ? addProdDate : undefined,
      shelfLifeDays: addInputType === 'seasoning' ? addShelfLife : undefined,
    });
    closeAddModal();
  };

  // 食材大全：一键加入「我的食材」
  const handleQuickAddCatalogToFridge = (ing: Ingredient) => {
    if (fridgeNameSet.has(ing.name)) {
      showToast(`「${ing.name}」冰箱已有，可在「我的食材」中拖动调整保质期`, 'info');
      return;
    }
    const isSeasoning = ing.category === '调料';
    addFridgeItem({
      ingredientId: ing.id,
      name: ing.name,
      category: ing.category,
      emoji: ing.emoji,
      remainingDays: isSeasoning ? ing.defaultShelfDays : Math.min(30, Math.max(1, ing.defaultShelfDays || 7)),
      inputType: isSeasoning ? 'seasoning' : 'fresh',
      productionDate: isSeasoning ? getTodayIsoDate() : undefined,
      shelfLifeDays: isSeasoning ? ing.defaultShelfDays : undefined,
    });
  };

  // 打开自定义添加食材弹窗
  const openCustomIngredientModal = (prefillName = '') => {
    const clean = prefillName.trim();
    setCustomName(clean);
    if (clean) {
      const inferred = inferIngredientCategory(clean);
      setCustomCategory(inferred.category);
      setCustomEmoji(inferred.emoji);
    } else {
      setCustomCategory('鲜蔬');
      setCustomEmoji('🥬');
    }
    setCustomCategoryOverride(false);
    setShowCustomCategoryPicker(false);
    setCustomNutritionHint('');
    setCustomAlsoAddFridge(true);
    setShowCustomModal(true);
  };

  const handleConfirmCustomIngredient = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customName.trim();
    if (!clean) {
      showToast('请输入食材名称', 'warning');
      return;
    }
    const inferred = inferIngredientCategory(clean);
    const finalCat = customCategoryOverride ? customCategory : inferred.category;
    const finalEmoji = customCategoryOverride ? customEmoji : inferred.emoji;
    const created = addCustomIngredient({
      name: clean,
      category: finalCat,
      emoji: finalEmoji,
      defaultShelfDays: inferred.defaultShelfDays,
      nutritionHint: customNutritionHint.trim() || undefined,
    });
    if (customAlsoAddFridge && !fridgeNameSet.has(created.name)) {
      const isSeasoning = created.category === '调料';
      addFridgeItem({
        ingredientId: created.id,
        name: created.name,
        category: created.category,
        emoji: created.emoji,
        remainingDays: isSeasoning ? created.defaultShelfDays : Math.min(30, Math.max(1, created.defaultShelfDays || 7)),
        inputType: isSeasoning ? 'seasoning' : 'fresh',
        productionDate: isSeasoning ? getTodayIsoDate() : undefined,
        shelfLifeDays: isSeasoning ? created.defaultShelfDays : undefined,
      });
    }
    setShowCustomModal(false);
  };

  const getExpiryMeta = (days: number) => {
    if (days <= 2) {
      return {
        bg: 'var(--danger-soft)',
        color: 'var(--danger)',
        text: days <= 0 ? '今日到期 · 优先吃' : `剩 ${days} 天 · 优先消耗`,
      };
    }
    if (days <= 5) {
      return {
        bg: 'var(--accent-soft)',
        color: 'var(--brand-strong)',
        text: `剩 ${days} 天 · 趁新鲜`,
      };
    }
    return {
      bg: 'var(--success-soft)',
      color: 'var(--success)',
      text: `预计保鲜 ${days} 天`,
    };
  };

  const getSliderFreshnessHint = (days: number) => {
    if (days <= 2) return { text: '临期提醒 · 建议尽快做掉', color: 'var(--danger)' };
    if (days <= 6) return { text: '新鲜期 · 适合近几天吃', color: 'var(--brand-strong)' };
    return { text: '状态良好 · 可安心存放', color: 'var(--success)' };
  };

  const remainingLibraryCount = Math.max(0, filteredLibraryItems.length - displayedLibraryItems.length);

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶部栏：清晰区分「我的食材（我的冰箱）」与「食材大全」 */}
      <header
        className="shrink-0 pt-safe px-4 pb-3 border-b"
        style={
          isModernStyle
            ? {
                backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
                backdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                WebkitBackdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                borderColor: 'var(--glass-border, var(--border))',
              }
            : {
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
              }
        }
      >
        <div className="pb-2 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between gap-2">
            <div className="zf-eyebrow">MY FRIDGE & INGREDIENT ATLAS</div>
            {activeSubTab === 'library' && (
              <button
                type="button"
                onClick={() => openCustomIngredientModal(searchQuery)}
                className="zf-chip px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                style={{ color: 'var(--brand-strong)', borderColor: 'var(--brand)' }}
              >
                <Plus className="w-3 h-3" />
                自定义食材
              </button>
            )}
          </div>

          {/* 主切换 Tab */}
          <div className="flex items-center gap-5 mt-1.5">
            <button
              type="button"
              onClick={() => handleSwitchSubTab('fridge')}
              className="relative pb-1.5 flex items-center gap-1.5 text-sm font-bold transition-colors cursor-pointer"
              style={{
                color: activeSubTab === 'fridge' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <Refrigerator className="w-3.5 h-3.5" strokeWidth={2} />
              <span className="zf-display">我的食材</span>
              <span
                className="text-[10px] font-normal hidden sm:inline"
                style={{ color: 'var(--text-muted)' }}
              >
                我的冰箱
              </span>
              <span
                className="zf-num text-[10px] font-semibold px-1.5 py-0.5 leading-none"
                style={{
                  backgroundColor: activeSubTab === 'fridge' ? 'var(--brand-soft)' : 'var(--bg-soft)',
                  color: activeSubTab === 'fridge' ? 'var(--brand-strong)' : 'var(--text-muted)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {fridgeItems.length}
              </span>
              {activeSubTab === 'fridge' && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: 'var(--brand)' }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSubTab('library')}
              className="relative pb-1.5 flex items-center gap-1.5 text-sm font-bold transition-colors cursor-pointer"
              style={{
                color: activeSubTab === 'library' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <BookOpen className="w-3.5 h-3.5" strokeWidth={2} />
              <span className="zf-display">食材大全</span>
              <span
                className="zf-num text-[10px] font-semibold px-1.5 py-0.5 leading-none"
                style={{
                  backgroundColor: activeSubTab === 'library' ? 'var(--brand-soft)' : 'var(--bg-soft)',
                  color: activeSubTab === 'library' ? 'var(--brand-strong)' : 'var(--text-muted)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {ingredients.length}
              </span>
              {activeSubTab === 'library' && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: 'var(--brand)' }}
                />
              )}
            </button>
          </div>

          {/* 一行轻量三概念分工说明 */}
          <p className="text-[10px] mt-1.5 truncate" style={{ color: 'var(--text-muted)' }}>
            我的食材=家里现有 · 食材大全={ingredients.length}+图鉴 · 菜篮子=做菜待选
          </p>
        </div>

        {/* 搜索框 */}
        <div className="relative mt-2.5 flex items-center">
          <Search
            className="w-3.5 h-3.5 absolute left-3 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSubTab === 'fridge'
                ? '搜索我的冰箱食材，如：番茄、鸡胸肉…'
                : `搜索 ${ingredients.length}+ 食材大全与营养，如：西兰花、高蛋白…`
            }
            className="zf-input w-full pl-8 pr-8 py-2 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="absolute right-2.5 p-0.5 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 分类筛选条（支持再次点击取消回「全部」） */}
        <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleToggleCategory(cat)}
                className={`shrink-0 px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                  active ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </header>

      {/* 主滚动区（底部预留双区单手操作栏空间） */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-24 space-y-3 no-scrollbar">
        {activeSubTab === 'fridge' ? (
          <>
            {/* 临期提醒横幅 */}
            {expiringItems.length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyExpiring((v) => !v)}
                className="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                style={{
                  backgroundColor: onlyExpiring ? 'var(--danger)' : 'var(--danger-soft)',
                  border: 'var(--border-w) solid var(--danger)',
                  borderLeftWidth: '3px',
                  borderRadius: 'var(--r-card)',
                  color: onlyExpiring ? 'var(--text-on-brand, #FFFFFF)' : 'var(--danger)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                  <div className="min-w-0">
                    <div className="zf-num text-xs font-bold">
                      有 {expiringItems.length} 样食材临近保质期
                    </div>
                    <div className="text-[11px] opacity-90 truncate">
                      {expiringItems.map((i) => `${i.name}(剩${i.remainingDays}天)`).join(' · ')}
                    </div>
                  </div>
                </div>
                <span
                  className="shrink-0 text-[10px] font-semibold px-2 py-1"
                  style={{
                    backgroundColor: onlyExpiring ? 'var(--bg-card)' : 'var(--danger)',
                    color: onlyExpiring ? 'var(--danger)' : 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {onlyExpiring ? '显示全部' : '只看临期'}
                </span>
              </button>
            )}

            {/* 我的食材列表 */}
            {filteredFridgeItems.length === 0 ? (
              <div className="zf-card p-6 text-center space-y-3">
                <Refrigerator className="w-8 h-8 mx-auto" style={{ color: 'var(--text-muted)' }} strokeWidth={1.5} />
                <div>
                  <div className="zf-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {onlyExpiring
                      ? '当前筛选暂无临期食材'
                      : hasActiveFilter
                        ? '没有找到匹配的冰箱食材'
                        : '我的冰箱还是空的'}
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                    {hasActiveFilter
                      ? '可以重置筛选条件，或直接语音快速录入新食材'
                      : '点击底部「语音 / 快速录入」，动动嘴就能把刚买的菜放进冰箱'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="zf-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-xs cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      重置筛选
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAddModal('voice')}
                    className="zf-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    立即录入
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredFridgeItems.map((item) => {
                  const meta = getExpiryMeta(item.remainingDays);
                  const inBasket = basketNames.includes(item.name);

                  return (
                    <div
                      key={item.id}
                      onClick={() =>
                        setRecipeModalItem({
                          name: item.name,
                          emoji: item.emoji,
                          category: item.category,
                        })
                      }
                      className="zf-card zf-modern-hover p-3 flex items-center gap-3 cursor-pointer"
                      style={
                        item.remainingDays <= 2
                          ? { borderLeftWidth: '3px', borderLeftColor: 'var(--danger)' }
                          : undefined
                      }
                    >
                      <div
                        className="w-11 h-11 flex items-center justify-center text-xl shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-soft)',
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        {item.emoji}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="zf-display text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {item.name}
                          </span>
                          <span
                            className="text-[10px] px-1.5 py-0.5 font-medium shrink-0"
                            style={{
                              backgroundColor: 'var(--bg-soft)',
                              color: 'var(--text-secondary)',
                              borderRadius: 'var(--r-chip)',
                            }}
                          >
                            {item.category}
                          </span>
                          {item.quantity?.trim() && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 shrink-0"
                              style={{
                                backgroundColor: 'var(--bg-soft)',
                                color: 'var(--text-muted)',
                                borderRadius: 'var(--r-chip)',
                              }}
                            >
                              {item.quantity.trim()}
                            </span>
                          )}
                        </div>
                        <div className="zf-num flex items-center flex-wrap gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(item);
                            }}
                            title="点击拖动调整保质期"
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 cursor-pointer"
                            style={{
                              backgroundColor: meta.bg,
                              color: meta.color,
                              borderRadius: 'var(--r-chip)',
                            }}
                          >
                            {meta.text}
                          </button>
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            点卡片看可做菜谱
                          </span>
                        </div>
                      </div>

                      {/* 右侧操作：拖动调整保质期 + 加入菜篮子 */}
                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`调整${item.name}保质期`}
                          onClick={() => openEditModal(item)}
                          className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          aria-label={`把${item.name}加入菜篮子`}
                          onClick={() => {
                            toggleBasketItem(item.name);
                            showToast(
                              inBasket ? `已移出菜篮子：${item.name}` : `已加入菜篮子：${item.name}`,
                              'success'
                            );
                          }}
                          className={`w-8 h-8 flex items-center justify-center cursor-pointer ${
                            inBasket ? 'zf-btn-primary' : 'zf-btn-secondary'
                          }`}
                        >
                          {inBasket ? (
                            <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                          ) : (
                            <ShoppingBasket className="w-3.5 h-3.5" strokeWidth={1.8} />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Tab 2：食材大全（252+ 图鉴，彻底去除保质期天数展示） */
          <>
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="min-w-0">
                <span className="zf-eyebrow">INGREDIENT ENCYCLOPEDIA</span>
                <div className="zf-num text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  共 {filteredLibraryItems.length} 种食材
                  {displayedLibraryItems.length < filteredLibraryItems.length
                    ? ` · 当前显示 ${displayedLibraryItems.length} 种`
                    : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => openCustomIngredientModal(searchQuery)}
                className="zf-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer shrink-0"
                style={{ color: 'var(--brand-strong)', borderColor: 'var(--brand)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                自定义添加食材
              </button>
            </div>

            {filteredLibraryItems.length === 0 ? (
              <div className="zf-card p-6 text-center space-y-3">
                <BookOpen className="w-8 h-8 mx-auto" style={{ color: 'var(--text-muted)' }} strokeWidth={1.5} />
                <div>
                  <div className="zf-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    食材大全暂未找到「{searchQuery || selectedCategory}」
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                    可以重置筛选条件，或一键将该食材自定义收录进你的专属食材大全
                  </p>
                </div>
                <div className="flex items-center justify-center flex-wrap gap-2 pt-1">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="zf-btn-secondary inline-flex items-center gap-1 px-3 py-2 text-xs cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      重置筛选
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openCustomIngredientModal(searchQuery)}
                    className="zf-btn-primary inline-flex items-center gap-1 px-3.5 py-2 text-xs cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {searchQuery.trim() ? `添加「${searchQuery.trim()}」` : '自定义添加食材'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  {displayedLibraryItems.map((ing) => {
                    const inBasket = basketNames.includes(ing.name);
                    const inFridge = fridgeNameSet.has(ing.name);
                    const recipeCount = recipeCountMap.get(ing.id) ?? 0;

                    return (
                      <div
                        key={ing.id}
                        onClick={() =>
                          setRecipeModalItem({
                            name: ing.name,
                            emoji: ing.emoji,
                            category: ing.category,
                            nutritionHint: ing.nutritionHint,
                          })
                        }
                        className="zf-card zf-modern-hover p-3 flex flex-col justify-between gap-2.5 cursor-pointer"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-1">
                            <div
                              className="w-10 h-10 flex items-center justify-center text-xl shrink-0"
                              style={{
                                backgroundColor: 'var(--bg-soft)',
                                border: '1px solid var(--border)',
                                borderRadius: 'var(--r-btn)',
                              }}
                            >
                              {ing.emoji}
                            </div>
                            <div className="flex flex-col items-end gap-1">
                              <span
                                className="text-[10px] font-medium px-1.5 py-0.5"
                                style={{
                                  backgroundColor: 'var(--bg-soft)',
                                  color: 'var(--text-secondary)',
                                  borderRadius: 'var(--r-chip)',
                                }}
                              >
                                {ing.category}
                              </span>
                              {inFridge && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5"
                                  style={{
                                    backgroundColor: 'var(--success-soft)',
                                    color: 'var(--success)',
                                    borderRadius: 'var(--r-chip)',
                                  }}
                                >
                                  冰箱已有
                                </span>
                              )}
                              {!inFridge && ing.isCustom && (
                                <span
                                  className="text-[9px] font-semibold px-1.5 py-0.5"
                                  style={{
                                    backgroundColor: 'var(--brand-soft)',
                                    color: 'var(--brand-strong)',
                                    borderRadius: 'var(--r-chip)',
                                  }}
                                >
                                  自定义
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-1 mt-2">
                            <h3 className="zf-display text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {ing.name}
                            </h3>
                            {recipeCount > 0 && (
                              <span className="zf-num text-[10px] shrink-0" style={{ color: 'var(--brand-strong)' }}>
                                {recipeCount}菜谱
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] line-clamp-2 mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                            {ing.nutritionHint}
                          </p>
                        </div>

                        {/* 双一键动作：加入我的食材 / 加入菜篮子（无保质期展示） */}
                        <div
                          className="grid grid-cols-2 gap-1.5 pt-2 border-t"
                          style={{ borderColor: 'var(--border)' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleQuickAddCatalogToFridge(ing)}
                            className="inline-flex items-center justify-center gap-0.5 px-1.5 py-1.5 text-[10px] font-semibold cursor-pointer zf-chip"
                            style={
                              inFridge
                                ? {
                                    backgroundColor: 'var(--success-soft)',
                                    color: 'var(--success)',
                                    borderColor: 'transparent',
                                  }
                                : undefined
                            }
                          >
                            {inFridge ? <Check className="w-3 h-3 shrink-0" /> : <Refrigerator className="w-3 h-3 shrink-0" />}
                            <span className="truncate">{inFridge ? '冰箱已有' : '入我食材'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              toggleBasketItem(ing.name);
                              showToast(
                                inBasket ? `已移出菜篮子：${ing.name}` : `已加入菜篮子：${ing.name}`,
                                'success'
                              );
                            }}
                            className={`inline-flex items-center justify-center gap-0.5 px-1.5 py-1.5 text-[10px] font-semibold cursor-pointer ${
                              inBasket ? 'zf-chip-active' : 'zf-chip'
                            }`}
                          >
                            {inBasket ? <Check className="w-3 h-3 shrink-0" /> : <ShoppingBasket className="w-3 h-3 shrink-0" />}
                            <span className="truncate">{inBasket ? '已在篮' : '加菜篮'}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* 平滑分批加载更多 */}
                {remainingLibraryCount > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleLibraryCount((c) => c + LIBRARY_PAGE_SIZE)}
                      className="zf-btn-secondary flex-1 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      加载更多食材（剩余 {remainingLibraryCount} 种）
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleLibraryCount(filteredLibraryItems.length)}
                      className="zf-chip px-3 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      全部展开
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>

      {/* 底部拇指热区单手双区操作栏（FloatingChef 在食材页已自动上移避让） */}
      <div className="absolute bottom-2.5 inset-x-3 z-20 flex items-center gap-2">
        {/* 左槽：菜篮子（已选 N 样） */}
        <button
          type="button"
          onClick={() => setShowBasketDrawer(true)}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-3.5 py-2.5 transition-transform active:scale-[0.98] cursor-pointer ${
            isModernStyle ? 'zf-glass-float rounded-full' : ''
          }`}
          style={
            isModernStyle
              ? {
                  backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--glass-border, var(--border))',
                  borderRadius: '999px',
                  boxShadow: 'var(--nav-float-shadow, var(--shadow-float))',
                  backdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                  WebkitBackdropFilter: 'blur(var(--glass-blur, 18px)) saturate(175%)',
                }
              : {
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  border: 'var(--border-w) solid var(--border-strong)',
                  borderRadius: 'var(--r-btn)',
                  boxShadow: 'var(--shadow-float)',
                }
          }
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShoppingBasket
              className="w-4 h-4 shrink-0"
              strokeWidth={2}
              style={{ color: 'var(--brand)' }}
            />
            <div className="flex flex-col items-start leading-tight min-w-0">
              <span className="text-xs font-bold truncate">
                菜篮子（已选 {basketNames.length} 样）
              </span>
              <span className="text-[10px] truncate max-w-[140px]" style={{ color: 'var(--text-muted)' }}>
                {basketNames.length > 0 ? basketNames.slice(0, 3).join(' · ') : '点此挑选做菜食材'}
              </span>
            </div>
          </div>
          <span
            className="zf-num shrink-0 min-w-[20px] h-5 px-1.5 text-[10px] font-bold flex items-center justify-center"
            style={{
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-strong)',
              borderRadius: '999px',
            }}
          >
            {basketNames.length}
          </span>
        </button>

        {/* 右主槽：🎙 语音 / 快速录入（单手拇指高频入口） */}
        <button
          type="button"
          onClick={() => openAddModal('voice')}
          className={`zf-btn-primary shrink-0 flex items-center justify-center gap-1.5 px-4 py-3 text-xs font-bold cursor-pointer ${
            isModernStyle ? 'rounded-full' : ''
          }`}
          style={isModernStyle ? { borderRadius: '999px' } : undefined}
        >
          <Mic className="w-4 h-4 shrink-0" strokeWidth={2.2} />
          <span>语音 / 快速录入</span>
        </button>
      </div>

      {/* 菜篮子快捷管理抽屉 */}
      {showBasketDrawer && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setShowBasketDrawer(false)}
        >
          <div
            className="zf-modal w-full max-h-[78%] flex flex-col overflow-hidden animate-zf-pop"
            style={{
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex justify-center pt-2.5 pb-1">
              <span className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            </div>

            <div className="px-4 pt-1 pb-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="zf-eyebrow">COOKING BASKET</div>
                <h3 className="zf-display text-base font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  菜篮子（已选 {basketNames.length} 样）
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  做菜待选食材区，不会扣减你的冰箱记录
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭菜篮子"
                onClick={() => setShowBasketDrawer(false)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 no-scrollbar">
              {basketNames.length === 0 ? (
                <div className="zf-surface p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  菜篮子空空的，点下方「我的食材」快速放几样进去吧
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      本顿准备下锅的食材
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        clearBasket();
                        showToast('已清空菜篮子', 'info');
                      }}
                      className="text-[11px] font-medium cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      清空菜篮
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {basketNames.map((name) => {
                      const matched = ingredients.find((i) => i.name === name);
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => toggleBasketItem(name)}
                          className="zf-chip-active px-2.5 py-1 text-xs font-semibold cursor-pointer"
                        >
                          <span>{matched?.emoji ?? '🥗'}</span>
                          <span>{name}</span>
                          <X className="w-3 h-3 opacity-80" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 从我的食材快速点选进菜篮子 */}
              {fridgeItems.length > 0 && (
                <div>
                  <div className="text-xs font-semibold mb-2" style={{ color: 'var(--text-secondary)' }}>
                    从「我的食材」一键加减
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {fridgeItems.map((item) => {
                      const selected = basketNames.includes(item.name);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleBasketItem(item.name)}
                          className={`px-2.5 py-1 text-xs font-medium cursor-pointer ${
                            selected ? 'zf-chip-active' : 'zf-chip'
                          }`}
                        >
                          <span>{item.emoji}</span>
                          <span>{item.name}</span>
                          {item.remainingDays <= 2 && (
                            <span className="text-[9px] opacity-85">临期</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 py-3 pb-safe border-t grid grid-cols-2 gap-2" style={{ borderColor: 'var(--border)' }}>
              <button
                type="button"
                onClick={() => {
                  setShowBasketDrawer(false);
                  if (basketNames.length > 0) {
                    openRecipesByIngredient(basketNames[0]);
                  } else {
                    switchTab('recipes');
                  }
                }}
                className="zf-btn-secondary py-2.5 text-xs font-semibold cursor-pointer"
              >
                匹配可做菜谱
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBasketDrawer(false);
                  navigate({
                    name: 'cooking-game',
                    initialIngredientNames: basketNames,
                  });
                }}
                className="zf-btn-primary py-2.5 text-xs font-semibold cursor-pointer"
              >
                去实验厨房搭配
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 半屏食材对应食谱快看弹窗 */}
      {recipeModalItem && (
        <IngredientRecipeModal
          ingredientName={recipeModalItem.name}
          emoji={recipeModalItem.emoji}
          category={recipeModalItem.category}
          nutritionHint={recipeModalItem.nutritionHint}
          onClose={() => setRecipeModalItem(null)}
        />
      )}

      {/* 保质期滑动条编辑抽屉 */}
      {editingItem && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setEditingItem(null)}
        >
          <div
            className="zf-modal w-full p-4 pt-2 pb-safe space-y-4 animate-zf-pop"
            style={{
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶部拖拽条 */}
            <div className="flex justify-center pb-0.5">
              <span className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            </div>

            <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{editingItem.emoji}</span>
                <div>
                  <div className="zf-eyebrow">FRESHNESS SLIDER</div>
                  <h3 className="zf-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    调整「{editingItem.name}」保质期
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭编辑弹窗"
                onClick={() => setEditingItem(null)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {/* 生鲜滑块 vs 长效包装日期 */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  保质期调整方式
                </span>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => setEditUseDateMode(false)}
                    className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      !editUseDateMode ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    拖动天数
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditUseDateMode(true)}
                    className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      editUseDateMode ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    包装日期
                  </button>
                </div>
              </div>

              {!editUseDateMode ? (
                <div className="zf-surface p-3 space-y-2.5">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        觉得不新鲜随时向左拖动
                      </div>
                      <div
                        className="text-[11px] font-semibold mt-0.5"
                        style={{ color: getSliderFreshnessHint(editDays).color }}
                      >
                        {getSliderFreshnessHint(editDays).text}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="减少一天"
                        onClick={() => setEditDays((d) => Math.max(1, d - 1))}
                        className="zf-btn-secondary w-7 h-7 text-sm font-bold flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        className="zf-num min-w-[54px] text-center text-lg font-bold"
                        style={{ color: editDays <= 2 ? 'var(--danger)' : 'var(--brand-strong)' }}
                      >
                        {editDays} 天
                      </span>
                      <button
                        type="button"
                        aria-label="增加一天"
                        onClick={() => setEditDays((d) => Math.min(30, d + 1))}
                        className="zf-btn-secondary w-7 h-7 text-sm font-bold flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={1}
                    max={30}
                    value={Math.min(30, Math.max(1, editDays))}
                    onChange={(e) => setEditDays(Number(e.target.value))}
                    className="w-full accent-[var(--brand)] cursor-pointer"
                  />

                  <div className="grid grid-cols-5 gap-1.5">
                    {SHELF_QUICK_TICKS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditDays(preset)}
                        className={`zf-num py-1.5 text-[11px] font-semibold justify-center cursor-pointer ${
                          editDays === preset ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {preset}天
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="zf-surface p-3 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      生产日期
                    </label>
                    <input
                      type="date"
                      value={editProdDate}
                      onChange={(e) => setEditProdDate(e.target.value)}
                      className="zf-input w-full h-9 px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                      保质期（天）
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={1095}
                      value={editShelfLife}
                      onChange={(e) => setEditShelfLife(Math.max(7, Number(e.target.value) || 30))}
                      className="zf-input zf-num w-full h-9 px-2 text-xs"
                    />
                  </div>
                  <div
                    className="col-span-2 px-2.5 py-1.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                      borderRadius: 'var(--r-chip)',
                    }}
                  >
                    按今日日期自动推算：预计剩余 <strong className="zf-num">{computedEditSeasoningDays} 天</strong>
                  </div>
                </div>
              )}

              {/* 可选轻量份量备注（默认折叠，不鼓励维护库存数字） */}
              <div className="zf-surface px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowEditUnitPicker((v) => !v)}
                  className="w-full flex items-center justify-between text-xs cursor-pointer"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span>
                    轻量份量备注（选填）
                    {editUnitTag ? `：${editUnitTag}` : '：未标注'}
                  </span>
                  {showEditUnitPicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showEditUnitPicker && (
                  <div className="mt-2 pt-2 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex flex-wrap gap-1.5">
                      {COMMON_UNIT_OPTIONS.slice(0, 8).map((opt) => {
                        const tagValue = `1 ${opt.unit}`;
                        const active = editUnitTag === tagValue;
                        return (
                          <button
                            key={opt.unit}
                            type="button"
                            onClick={() => setEditUnitTag(active ? '' : tagValue)}
                            className={`px-2 py-1 text-[10px] font-medium cursor-pointer ${
                              active ? 'zf-chip-active' : 'zf-chip'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                      {editUnitTag && (
                        <button
                          type="button"
                          onClick={() => setEditUnitTag('')}
                          className="px-2 py-1 text-[10px] font-medium cursor-pointer zf-chip"
                          style={{ color: 'var(--danger)' }}
                        >
                          清除标注
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  removeFridgeItem(editingItem.id);
                  setEditingItem(null);
                }}
                className="flex items-center justify-center gap-1 px-4 py-2.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                  border: '1px solid var(--danger)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                吃完了/移除
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="zf-btn-primary flex-1 py-2.5 text-xs font-semibold cursor-pointer"
              >
                保存保质期
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 语音优先极简录入抽屉（单手场景重构） */}
      {showAddModal && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={closeAddModal}
        >
          <div
            className="zf-modal w-full max-h-[90%] flex flex-col overflow-hidden animate-zf-pop"
            style={{
              backgroundColor: 'var(--bg-page)',
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 顶部拖拽条 */}
            <div className="shrink-0 flex justify-center pt-2.5 pb-1" style={{ backgroundColor: 'var(--bg-card)' }}>
              <span className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            </div>

            <div
              className="shrink-0 px-4 pt-1 pb-3 border-b flex items-center justify-between"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">VOICE-FIRST QUICK ENTRY</div>
                <h3 className="zf-display text-base font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  录入到「我的食材」
                </h3>
              </div>
              <button
                type="button"
                aria-label="关闭录入抽屉"
                onClick={closeAddModal}
                className="w-8 h-8 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 录入方式切换：语音录入排第一位，拍照/扫码次级备选 */}
            <div
              className="shrink-0 px-4 py-2 border-b grid grid-cols-3 gap-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
            >
              {[
                { id: 'voice' as const, label: '语音录入', badge: '推荐', Icon: Mic },
                { id: 'photo' as const, label: '拍照识别', badge: '', Icon: Camera },
                { id: 'scan' as const, label: '扫码录入', badge: '', Icon: ScanBarcode },
              ].map(({ id, label, badge, Icon }) => {
                const active = entryTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      stopVoiceCapture();
                      setEntryTab(id);
                    }}
                    className={`py-2 px-2 text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                      active ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                    {badge && !active && (
                      <span
                        className="text-[9px] px-1 rounded"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-strong)' }}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleConfirmAdd} className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 no-scrollbar">
              {/* 顶部智能识别卡片（默认聚焦语音快速录入） */}
              {entryTab === 'voice' && (
                <div className="zf-card p-3.5 space-y-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartVoiceCapture}
                      className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
                        isListening ? 'animate-pulse' : ''
                      }`}
                      style={{
                        backgroundColor: isListening ? 'var(--danger)' : 'var(--brand)',
                        color: 'var(--text-on-brand, #FFFFFF)',
                        boxShadow: isListening
                          ? '0 0 0 6px color-mix(in srgb, var(--danger) 20%, transparent)'
                          : '0 0 0 5px color-mix(in srgb, var(--brand) 16%, transparent)',
                      }}
                    >
                      {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {isListening ? '正在听你说食材…（点此停止）' : '一手拿菜，动嘴一键录入'}
                        </span>
                        <span
                          className="text-[9px] px-1.5 py-0.5 font-semibold"
                          style={{
                            backgroundColor: speechSupported ? 'var(--success-soft)' : 'var(--bg-soft)',
                            color: speechSupported ? 'var(--success)' : 'var(--text-muted)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {speechSupported ? '支持真实语音' : '仿真语音'}
                        </span>
                      </div>
                      <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {voiceStatusText || '试试说出“买了两根黄瓜和一盒鸡蛋”，系统会自动拆解、识别单位并归类'}
                      </p>

                      {/* 拟真语音波形条 */}
                      {isListening && (
                        <div className="flex items-end gap-1 h-4 mt-2">
                          {[45, 90, 65, 100, 55, 85, 40, 75, 95, 50].map((h, idx) => (
                            <span
                              key={idx}
                              className="w-1 rounded-full animate-pulse"
                              style={{
                                height: `${h}%`,
                                backgroundColor: 'var(--brand)',
                                animationDelay: `${idx * 70}ms`,
                              }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 语音转写结果回显 */}
                  {voiceTranscript && (
                    <div
                      className="px-3 py-2 text-xs flex items-center justify-between gap-2"
                      style={{
                        backgroundColor: 'var(--brand-soft)',
                        color: 'var(--brand-strong)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      <span className="truncate">🎙 “{voiceTranscript}”</span>
                      <button
                        type="button"
                        onClick={() => {
                          setVoiceTranscript('');
                          setVoiceDrafts([]);
                          setVoiceStatusText('');
                        }}
                        className="shrink-0 opacity-75 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* 快捷口语例句（一键体验多食材自动解析） */}
                  <div>
                    <div className="text-[10px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                      快捷口语例句（点一句立刻体验智能解析）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {VOICE_EXAMPLE_PHRASES.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => handleVoiceExampleTap(phrase)}
                          className="zf-chip px-2.5 py-1 text-[11px] font-medium cursor-pointer text-left"
                        >
                          “{phrase}”
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 语音多食材识别预览确认清单 */}
                  {voiceDrafts.length > 0 && (
                    <div
                      className="pt-3 border-t space-y-2"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                          识别预览（{voiceDrafts.length} 样已自动归类）
                        </span>
                        <button
                          type="button"
                          onClick={() => setVoiceDrafts([])}
                          className="text-[11px] cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          清空预览
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {voiceDrafts.map((draft) => (
                          <div
                            key={draft.id}
                            className="zf-surface px-2.5 py-2 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-lg shrink-0">{draft.emoji}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                                    {draft.name}
                                  </span>
                                  <span
                                    className="text-[10px] px-1.5 py-0.5 font-medium"
                                    style={{
                                      backgroundColor: 'var(--brand-soft)',
                                      color: 'var(--brand-strong)',
                                      borderRadius: 'var(--r-chip)',
                                    }}
                                  >
                                    {draft.category}
                                  </span>
                                  {draft.unitTag && (
                                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                      {draft.unitTag}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    保质期：
                                  </span>
                                  {[3, 7, 14].map((d) => (
                                    <button
                                      key={d}
                                      type="button"
                                      onClick={() =>
                                        setVoiceDrafts((prev) =>
                                          prev.map((it) =>
                                            it.id === draft.id ? { ...it, remainingDays: d } : it
                                          )
                                        )
                                      }
                                      className={`zf-num px-1.5 py-0.5 text-[10px] cursor-pointer ${
                                        draft.remainingDays === d ? 'zf-chip-active' : 'zf-chip'
                                      }`}
                                    >
                                      {d}天
                                    </button>
                                  ))}
                                  {![3, 7, 14].includes(draft.remainingDays) && (
                                    <span className="zf-num text-[10px] font-semibold" style={{ color: 'var(--brand-strong)' }}>
                                      当前 {draft.remainingDays}天
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`移除${draft.name}`}
                              onClick={() =>
                                setVoiceDrafts((prev) => prev.filter((it) => it.id !== draft.id))
                              }
                              className="p-1 cursor-pointer shrink-0"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmVoiceBatch}
                        className="zf-btn-primary w-full py-2.5 text-xs font-bold cursor-pointer"
                      >
                        一键存入全部（{voiceDrafts.length} 样）到我的食材
                      </button>
                    </div>
                  )}
                </div>
              )}

              {entryTab === 'photo' && (
                <div className="zf-card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        拍照识食材（备选方式）
                      </div>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        对准刚买的蔬菜肉蛋拍一张，自动识别名称与保鲜天数
                      </p>
                    </div>
                    <label className="zf-btn-primary px-3 py-1.5 text-xs cursor-pointer shrink-0 inline-flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5" />
                      选图/拍照
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handlePhotoOrScanSimulate('photo', `已识别照片「${file.name.slice(0, 10)}」`);
                          }
                        }}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={simulatingMode !== null}
                    onClick={() => handlePhotoOrScanSimulate('photo')}
                    className="zf-btn-secondary w-full py-2 text-xs font-semibold cursor-pointer"
                  >
                    {simulatingMode === 'photo' ? '正在视觉识别中…' : '体验拍照识别示例（自动填表）'}
                  </button>
                </div>
              )}

              {entryTab === 'scan' && (
                <div className="zf-card p-3.5 space-y-2.5">
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      条码扫码录入（备选方式）
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      适合生抽、燕麦片等带条码的预包装调料与干货
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={simulatingMode !== null}
                    onClick={() => handlePhotoOrScanSimulate('scan')}
                    className="zf-btn-primary w-full py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ScanBarcode className={`w-4 h-4 ${simulatingMode === 'scan' ? 'animate-pulse' : ''}`} />
                    {simulatingMode === 'scan' ? '正在扫描条码…' : '模拟扫描商品条码'}
                  </button>
                </div>
              )}

              {/* 单项快速补全 / 手动微调区 */}
              <div className="zf-card p-3.5 space-y-3">
                <div>
                  <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    食材名称（输入即自动归类）
                  </label>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-10 h-10 flex items-center justify-center text-lg shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      {addEmoji}
                    </span>
                    <input
                      type="text"
                      value={addName}
                      onChange={(e) => {
                        setAddName(e.target.value);
                        setCategoryManualOverride(false);
                      }}
                      placeholder="输入食材名，如：黄瓜、鸡胸肉、牛腩…"
                      className="zf-input flex-1 h-10 px-3 text-sm"
                    />
                  </div>

                  {/* 常见快选食材 */}
                  <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar">
                    {ingredients.slice(0, 8).map((quick) => (
                      <button
                        key={quick.id}
                        type="button"
                        onClick={() => {
                          setAddName(quick.name);
                          setCategoryManualOverride(false);
                          setDaysManualOverride(false);
                        }}
                        className="zf-chip shrink-0 px-2 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        {quick.emoji} {quick.name}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 系统自动归类展示（无需手动选分类，仅保留极轻的折叠修改开关） */}
                <div
                  className="px-3 py-2 flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--bg-soft)',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs min-w-0">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--brand)' }} />
                    <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      系统已自动归类为：
                      <strong className="ml-0.5" style={{ color: 'var(--text-primary)' }}>
                        {addCategory} {addEmoji}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCategoryPicker((v) => !v)}
                    className="text-[11px] font-semibold shrink-0 inline-flex items-center gap-0.5 cursor-pointer"
                    style={{ color: 'var(--brand-strong)' }}
                  >
                    修改分类
                    {showCategoryPicker ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {showCategoryPicker && (
                  <div className="grid grid-cols-5 gap-1.5">
                    {ALL_INGREDIENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategoryManualOverride(true);
                          setAddCategory(cat);
                          setAddEmoji(CATEGORY_EMOJI_MAP[cat]);
                          if (cat === '调料') {
                            setAddInputType('seasoning');
                          } else {
                            setAddInputType('fresh');
                          }
                        }}
                        className={`py-1.5 text-xs font-semibold justify-center cursor-pointer ${
                          addCategory === cat ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 可拖动保质期滑动条 */}
              <div className="zf-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    保质期（拖动滑块随手调）
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setAddInputType('fresh')}
                      className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        addInputType === 'fresh' ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      生鲜滑块
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddInputType('seasoning')}
                      className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        addInputType === 'seasoning' ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      包装日期
                    </button>
                  </div>
                </div>

                {addInputType === 'fresh' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span style={{ color: getSliderFreshnessHint(addRemainingDays).color }}>
                        {getSliderFreshnessHint(addRemainingDays).text}
                      </span>
                      <span
                        className="zf-num text-base font-bold"
                        style={{ color: addRemainingDays <= 2 ? 'var(--danger)' : 'var(--brand-strong)' }}
                      >
                        {addRemainingDays} 天
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      value={Math.min(30, Math.max(1, addRemainingDays))}
                      onChange={(e) => {
                        setDaysManualOverride(true);
                        setAddRemainingDays(Number(e.target.value));
                      }}
                      className="w-full accent-[var(--brand)] cursor-pointer"
                    />
                    <div className="grid grid-cols-5 gap-1.5">
                      {SHELF_QUICK_TICKS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            setDaysManualOverride(true);
                            setAddRemainingDays(d);
                          }}
                          className={`zf-num py-1 text-[11px] font-semibold justify-center cursor-pointer ${
                            addRemainingDays === d ? 'zf-chip-active' : 'zf-chip'
                          }`}
                        >
                          {d}天
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                        生产日期
                      </label>
                      <input
                        type="date"
                        value={addProdDate}
                        onChange={(e) => setAddProdDate(e.target.value)}
                        className="zf-input w-full h-9 px-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-medium block mb-1" style={{ color: 'var(--text-secondary)' }}>
                        保质期（天）
                      </label>
                      <input
                        type="number"
                        min={7}
                        max={1095}
                        value={addShelfLife}
                        onChange={(e) => setAddShelfLife(Math.max(7, Number(e.target.value) || 30))}
                        className="zf-input zf-num w-full h-9 px-2 text-xs"
                      />
                    </div>
                    <div
                      className="col-span-2 px-2.5 py-1.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--success-soft)',
                        color: 'var(--success)',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      按今日动态推算：预计剩余保质期约 <strong className="zf-num">{computedSeasoningRemaining} 天</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* 快捷单位点选（可选轻量份量标签，接入 COMMON_UNIT_OPTIONS） */}
              <div className="zf-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    份量参考（选填 · 点选即用）
                  </span>
                  {addUnit ? (
                    <button
                      type="button"
                      onClick={() => setAddUnit('')}
                      className="text-[11px] font-medium cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      已选：{addUnitCount} {addUnit} · 清除
                    </button>
                  ) : (
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      不维护库存可直接跳过
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {COMMON_UNIT_OPTIONS.map((opt) => {
                    const active = addUnit === opt.unit;
                    const subText = opt.label.includes('·') ? opt.label.split('·')[1].trim() : opt.hint;
                    return (
                      <button
                        key={opt.unit}
                        type="button"
                        onClick={() => setAddUnit(active ? '' : opt.unit)}
                        className={`px-2 py-1.5 text-left flex flex-col items-start gap-0.5 cursor-pointer ${
                          active ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        <span className="text-xs font-bold leading-none">{opt.unit}</span>
                        <span className="text-[9px] leading-tight opacity-80 truncate w-full">
                          {subText}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {addUnit && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <span className="text-[11px] shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      大概份量：
                    </span>
                    {['半', '1', '2', '3', '5'].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setAddUnitCount(cnt)}
                        className={`zf-num px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                          addUnitCount === cnt ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {cnt} {addUnit}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="zf-btn-primary w-full py-3 text-xs font-bold cursor-pointer mb-2"
              >
                {addName.trim()
                  ? `确认存入「${addName.trim()}」到我的食材`
                  : '确认存入我的食材'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 食材大全：自定义添加食材抽屉 */}
      {showCustomModal && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setShowCustomModal(false)}
        >
          <div
            className="zf-modal w-full p-4 pt-2 pb-safe space-y-3.5 animate-zf-pop"
            style={{
              borderBottom: 'none',
              borderLeft: 'none',
              borderRight: 'none',
              borderBottomLeftRadius: 0,
              borderBottomRightRadius: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pb-0.5">
              <span className="w-10 h-1 rounded-full" style={{ backgroundColor: 'var(--border-strong)' }} />
            </div>

            <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="zf-eyebrow">CUSTOM INGREDIENT</div>
                <h3 className="zf-display text-base font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  自定义添加食材到图鉴
                </h3>
              </div>
              <button
                type="button"
                aria-label="关闭自定义添加弹窗"
                onClick={() => setShowCustomModal(false)}
                className="w-8 h-8 flex items-center justify-center cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  color: 'var(--text-secondary)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCustomIngredient} className="space-y-3">
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  食材名称
                </label>
                <div className="flex items-center gap-2">
                  <span
                    className="w-10 h-10 flex items-center justify-center text-lg shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    {customEmoji}
                  </span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => {
                      setCustomName(e.target.value);
                      setCustomCategoryOverride(false);
                    }}
                    placeholder="如：折耳根、黑松露、红心芭乐…"
                    className="zf-input flex-1 h-10 px-3 text-sm"
                  />
                </div>
              </div>

              <div
                className="px-3 py-2 flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderRadius: 'var(--r-btn)',
                }}
              >
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  系统已自动归类为：
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {customCategory} {customEmoji}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomCategoryPicker((v) => !v)}
                  className="text-[11px] font-semibold cursor-pointer"
                  style={{ color: 'var(--brand-strong)' }}
                >
                  修改分类
                </button>
              </div>

              {showCustomCategoryPicker && (
                <div className="grid grid-cols-5 gap-1.5">
                  {ALL_INGREDIENT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCustomCategoryOverride(true);
                        setCustomCategory(cat);
                        setCustomEmoji(CATEGORY_EMOJI_MAP[cat]);
                      }}
                      className={`py-1.5 text-xs font-semibold justify-center cursor-pointer ${
                        customCategory === cat ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                  风味 / 营养简述（选填）
                </label>
                <input
                  type="text"
                  value={customNutritionHint}
                  onChange={(e) => setCustomNutritionHint(e.target.value)}
                  placeholder="例如：清脆爽口，凉拌小炒皆宜"
                  className="zf-input w-full h-10 px-3 text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={customAlsoAddFridge}
                  onChange={(e) => setCustomAlsoAddFridge(e.target.checked)}
                  className="accent-[var(--brand)]"
                />
                <span>同时加入到「我的食材（我的冰箱）」</span>
              </label>

              <button
                type="submit"
                className="zf-btn-primary w-full py-3 text-xs font-bold cursor-pointer"
              >
                保存到食材大全
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IngredientsPage;
