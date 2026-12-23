import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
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
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { COMMON_UNIT_OPTIONS, inferIngredientCategory } from '../data/mockData';
import { IngredientRecipeModal } from '../components/kitchen/IngredientRecipeModal';
import type { FridgeItem, Ingredient, IngredientCategory } from '../types';

const VEGETABLE_BASKET_IMG = '/assets/chef/image_0077c50c.png';

const CATEGORIES: Array<'全部' | IngredientCategory> = [
  '全部',
  '鲜蔬',
  '水果',
  '肉蛋',
  '水产',
  '主食',
  '调料',
];
const ALL_INGREDIENT_CATEGORIES: IngredientCategory[] = [
  '鲜蔬',
  '水果',
  '肉蛋',
  '水产',
  '主食',
  '调料',
];
const SHELF_QUICK_TICKS = [1, 3, 7, 14, 30] as const;
const LIBRARY_PAGE_SIZE = 48;

const CATEGORY_EMOJI_MAP: Record<IngredientCategory, string> = {
  鲜蔬: '🥬',
  水果: '🍎',
  肉蛋: '🥩',
  水产: '🐟',
  主食: '🍚',
  调料: '🫙',
};

const CATEGORY_BADGE_STYLE: Record<IngredientCategory, string> = {
  鲜蔬: 'bg-[#E8EFE3] text-[#5B7350]',
  水果: 'bg-[#FDF1E8] text-[#C8643B]',
  肉蛋: 'bg-[#F8EAE6] text-[#B85440]',
  水产: 'bg-[#E6F0F3] text-[#456D7A]',
  主食: 'bg-[#F6F1E2] text-[#8B6F36]',
  调料: 'bg-[#EFECE6] text-[#6B6254]',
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

// 剩余天数允许为 0：0 表示今天到期或已过期，界面按“今天到期/已过期”展示，不能再被抬成 1 天
function computeRemainingDaysFromProdDate(prodDateStr: string, shelfLifeDays: number): number {
  if (!prodDateStr) return Math.max(0, shelfLifeDays);
  const parts = prodDateStr.split('-').map((n) => Number(n));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return Math.max(0, shelfLifeDays);
  }
  const prod = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const passed = Math.max(0, Math.floor((today.getTime() - prod.getTime()) / (1000 * 3600 * 24)));
  return Math.max(0, shelfLifeDays - passed);
}

// 剩余天数为 0 时统一显示为“今日到期/已过期”（存储层只保留到 0，无法区分具体过期多久）
const EXPIRED_DAYS_LABEL = '今日到期/已过期';

function formatRemainingDaysText(days: number): string {
  return days <= 0 ? EXPIRED_DAYS_LABEL : `${days} 天`;
}

// Web Speech API 轻量类型声明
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
  '买了两个苹果、一盒草莓和两根黄瓜',
  '刚买了三个番茄、一把菠菜和一块鸡胸肉',
  '买了一袋燕麦片和一瓶生抽',
  '买了雪梨和无花果放四天',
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
    label: '拍照识别：新鲜香蕉',
    name: '香蕉',
    unitTag: '1 把',
    remainingDays: 4,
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

// 中文数字转阿拉伯数字：支持“十”“十二”“二十”“三十五”“一百”“一百零五”“两百二”等常见说法（最大到千位）
function parseChineseInteger(text: string): number | null {
  const digitMap: Record<string, number> = {
    零: 0,
    〇: 0,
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
  };
  const unitMap: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
  if (!text || !/^[零〇一二两俩三四五六七八九十百千]+$/.test(text)) return null;
  let total = 0;
  let current = 0;
  let lastUnit = 0;
  for (const ch of text) {
    if (ch in digitMap) {
      current = digitMap[ch];
      continue;
    }
    const unit = unitMap[ch];
    // “十二”这种省略了前导“一”的说法
    total += (current === 0 ? 1 : current) * unit;
    current = 0;
    lastUnit = unit;
  }
  if (current > 0) {
    // “两百二”= 220、“一千五”= 1500：末尾单个数字跟在百/千后面时按下一级单位算
    const isTrailingAbbrev = lastUnit >= 100 && !/[零〇]/.test(text) && /[百千][一二两俩三四五六七八九]$/.test(text);
    total += isTrailingAbbrev ? current * (lastUnit / 10) : current;
  }
  return total;
}

function chineseNumToText(raw: string): string {
  const trimmed = raw.trim();
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return trimmed;
  if (trimmed === '半') return '半';
  const parsed = parseChineseInteger(trimmed);
  if (parsed !== null) return String(parsed);
  return trimmed;
}

// 识别“放四天”“存10天”“保质期三十天”这类天数说法
const VOICE_DAYS_PATTERN =
  /(?:放|存|保质期|保鲜)\s*(?:个)?\s*(\d+|[零〇一二两俩三四五六七八九十百千]+)\s*天/;

function parseVoiceDays(numText: string): number | null {
  const parsedNum = Number(chineseNumToText(numText));
  if (Number.isNaN(parsedNum) || parsedNum <= 0) return null;
  return Math.min(365, Math.max(1, Math.round(parsedNum)));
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

  // 整句级别的天数：如“雪梨和无花果放四天”，“放四天”应作用于所有食材。
  // 只有整句恰好出现一处天数说法时才作为默认值，多处时各段用各自的天数。
  const globalDaysMatches = cleanedSentence.match(new RegExp(VOICE_DAYS_PATTERN.source, 'g')) ?? [];
  let sentenceDefaultDays: number | null = null;
  if (globalDaysMatches.length === 1) {
    const single = globalDaysMatches[0].match(VOICE_DAYS_PATTERN);
    if (single) sentenceDefaultDays = parseVoiceDays(single[1]);
  }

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

    let explicitDays: number | null = null;
    const daysMatch = working.match(VOICE_DAYS_PATTERN);
    if (daysMatch) {
      explicitDays = parseVoiceDays(daysMatch[1]);
      working = working.replace(daysMatch[0], '').trim();
    }
    if (explicitDays === null) {
      explicitDays = sentenceDefaultDays;
    }

    let unitTag: string | undefined;
    const qtyMatch = working.match(
      /(\d+(?:\.\d+)?|[一二两俩三四五六七八九十百半]+)\s*(份|个|颗|只|朵|根|把|块|盒|袋|包|瓶|斤|克|g|G|条|罐)/
    );
    if (qtyMatch) {
      const countStr = chineseNumToText(qtyMatch[1]);
      const unitStr = normalizeSpokenUnit(qtyMatch[2]);
      unitTag = `${countStr} ${unitStr}`;
      working = working.replace(qtyMatch[0], '').trim();
    }

    let name = working
      .replace(/^(?:新鲜|鲜嫩|有机|散装|盒装|袋装|一点|一些|点|些|的)+/, '')
      .replace(/(?:吧|呀|啊|哦|呢|的)$/, '')
      .trim();

    if (!name) return;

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
    profile,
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

  // 顶部双 Tab：我的食材 | 食材大全
  const [activeSubTab, setActiveSubTab] = useState<'fridge' | 'library'>('fridge');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'全部' | IngredientCategory>('全部');
  const [onlyExpiring, setOnlyExpiring] = useState(false);
  const [visibleLibraryCount, setVisibleLibraryCount] = useState(LIBRARY_PAGE_SIZE);

  // 悬浮菜篮子弹跳微动效
  const [basketBouncing, setBasketBouncing] = useState(false);
  const basketBounceTimerRef = useRef<number | null>(null);

  // 底部 AI 对话式快捷录入条（打字 / 语音 / 拍照）
  const [quickDialogText, setQuickDialogText] = useState('');
  const quickPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // 半屏食谱快查弹窗（不限 3 道，展示全部可做菜谱）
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

  // 语音/拍照/扫码高级录入抽屉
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
  const simPhotoTimerRef = useRef<number | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatusText, setVoiceStatusText] = useState('');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [voiceDrafts, setVoiceDrafts] = useState<ParsedVoiceDraft[]>([]);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  // 提交态防重复点击与失败保留表单
  const [savingQuick, setSavingQuick] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [savingAdd, setSavingAdd] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);

  // 食材大全：自定义添加食材弹窗
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<IngredientCategory>('鲜蔬');
  const [customEmoji, setCustomEmoji] = useState('🥬');
  const [customCategoryOverride, setCustomCategoryOverride] = useState(false);
  const [showCustomCategoryPicker, setShowCustomCategoryPicker] = useState(false);
  const [customNutritionHint, setCustomNutritionHint] = useState('');
  const [customAlsoAddFridge, setCustomAlsoAddFridge] = useState(true);

  useEffect(() => {
    return () => {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      if (rec) {
        // 卸载时先解绑回调再停止，避免 onend/onresult 在组件卸载后继续改状态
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
      if (simVoiceTimerRef.current) {
        window.clearTimeout(simVoiceTimerRef.current);
      }
      if (simPhotoTimerRef.current) {
        window.clearTimeout(simPhotoTimerRef.current);
      }
      if (basketBounceTimerRef.current) {
        window.clearTimeout(basketBounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setVisibleLibraryCount(LIBRARY_PAGE_SIZE);
  }, [searchQuery, selectedCategory, activeSubTab]);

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

  useEffect(() => {
    const clean = customName.trim();
    if (!clean || customCategoryOverride) return;
    const inferred = inferIngredientCategory(clean);
    setCustomCategory(inferred.category);
    setCustomEmoji(inferred.emoji);
  }, [customName, customCategoryOverride]);

  const triggerBasketBounce = () => {
    setBasketBouncing(true);
    if (basketBounceTimerRef.current) {
      window.clearTimeout(basketBounceTimerRef.current);
    }
    basketBounceTimerRef.current = window.setTimeout(() => setBasketBouncing(false), 380);
  };

  const handleToggleBasketWithFeedback = async (name: string) => {
    const alreadyIn = basketNames.includes(name);
    try {
      await toggleBasketItem(name);
      if (!alreadyIn) {
        triggerBasketBounce();
      }
      showToast(alreadyIn ? `已移出菜篮子：${name}` : `已加入菜篮子：${name}`, 'success');
    } catch {
      // 错误提示已在 AppContext 内统一弹出
    }
  };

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

  // 底部 AI 对话式快捷录入提交（一键解析多食材与水果自动归类）
  const handleQuickDialogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingQuick) return;
    const clean = quickDialogText.trim();
    if (!clean) return;
    const drafts = parseVoiceTranscriptToDrafts(clean, ingredients);
    if (drafts.length === 0) {
      showToast('未识别到具体食材名，试试输入“苹果2个、番茄3个”', 'warning');
      return;
    }
    setSavingQuick(true);
    try {
      const settled = await Promise.allSettled(
        drafts.map((draft) => {
          const matchedCatalog = ingredients.find((i) => i.name === draft.name);
          return addFridgeItem({
            ingredientId: matchedCatalog?.id,
            name: draft.name,
            category: draft.category,
            emoji: matchedCatalog?.emoji ?? draft.emoji,
            quantity: draft.unitTag,
            remainingDays: Math.max(1, draft.remainingDays),
            inputType: draft.inputType,
            productionDate: draft.inputType === 'seasoning' ? getTodayIsoDate() : undefined,
            shelfLifeDays:
              draft.inputType === 'seasoning' ? Math.max(30, draft.remainingDays) : undefined,
          });
        })
      );
      const succeeded = drafts.filter((_, idx) => settled[idx].status === 'fulfilled');
      if (succeeded.length === drafts.length) {
        const summary = succeeded.map((d) => `${d.emoji}${d.name}(${d.category})`).join('、');
        showToast(`已智能归类录入：${summary}`, 'success');
        setQuickDialogText('');
      } else if (succeeded.length > 0) {
        const failedNames = drafts
          .filter((_, idx) => settled[idx].status === 'rejected')
          .map((d) => d.name)
          .join('、');
        setQuickDialogText(failedNames);
        showToast(`已存入 ${succeeded.length} 样，以下未成功：${failedNames}`, 'warning');
      }
    } finally {
      setSavingQuick(false);
    }
  };

  // 打开编辑弹窗（保质期滑动条）
  const openEditModal = (item: FridgeItem) => {
    setEditingItem(item);
    const isLongSeasoning = item.inputType === 'seasoning' || item.remainingDays > 30;
    setEditUseDateMode(isLongSeasoning);
    setEditDays(Math.min(30, Math.max(0, item.remainingDays ?? 1)));
    setEditProdDate(item.productionDate || getTodayIsoDate());
    setEditShelfLife(item.shelfLifeDays || Math.max(30, item.remainingDays || 180));
    setEditUnitTag(item.quantity ?? '');
    setShowEditUnitPicker(false);
  };

  const computedEditSeasoningDays = useMemo(
    () => computeRemainingDaysFromProdDate(editProdDate, editShelfLife),
    [editProdDate, editShelfLife]
  );

  const handleSaveEdit = async () => {
    if (!editingItem || savingEdit) return;
    const nextDays = editUseDateMode ? computedEditSeasoningDays : Math.max(0, editDays);
    const trimmedQuantity = editUnitTag.trim();
    setSavingEdit(true);
    try {
      await updateFridgeItem(editingItem.id, {
        remainingDays: nextDays,
        inputType: editUseDateMode ? 'seasoning' : 'fresh',
        productionDate: editUseDateMode ? editProdDate : null,
        shelfLifeDays: editUseDateMode ? editShelfLife : null,
        quantity: trimmedQuantity ? trimmedQuantity : null,
      });
      setEditingItem(null);
    } catch {
      // 保留编辑抽屉，便于重试
    } finally {
      setSavingEdit(false);
    }
  };

  // keepPendingResult=true 仅用于用户主动点“停止收音”：保留回调，让已识别的文字在 onend 时照常解析。
  // 其余场景（关闭/重开弹窗、点例句）先解绑回调再 stop，防止旧识别的迟到回调覆盖新状态。
  const stopVoiceCapture = (keepPendingResult = false) => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      if (!keepPendingResult) {
        rec.onstart = null;
        rec.onresult = null;
        rec.onerror = null;
        rec.onend = null;
      }
      try {
        rec.stop();
      } catch {
        // 忽略
      }
    }
    if (simVoiceTimerRef.current) {
      window.clearTimeout(simVoiceTimerRef.current);
      simVoiceTimerRef.current = null;
    }
    setIsListening(false);
  };

  const closeAddModal = () => {
    stopVoiceCapture();
    if (simPhotoTimerRef.current) {
      window.clearTimeout(simPhotoTimerRef.current);
      simPhotoTimerRef.current = null;
    }
    setSimulatingMode(null);
    setShowAddModal(false);
  };

  const openAddModal = (initialTab: 'voice' | 'photo' | 'scan' = 'voice') => {
    stopVoiceCapture();
    if (simPhotoTimerRef.current) {
      window.clearTimeout(simPhotoTimerRef.current);
      simPhotoTimerRef.current = null;
    }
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

    setVoiceDrafts(parsed);
    setVoiceStatusText(`一次识别出 ${parsed.length} 样食材，已全部自动归类`);
    showToast(`已识别 ${parsed.length} 样食材，确认即可一键存入`, 'success');
  };

  const handleStartVoiceCapture = () => {
    if (isListening) {
      stopVoiceCapture(true);
      setVoiceStatusText('已停止收音');
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      const phrase = VOICE_EXAMPLE_PHRASES[simCounter % VOICE_EXAMPLE_PHRASES.length];
      setSimCounter((c) => c + 1);
      setIsListening(true);
      setVoiceTranscript('');
      setVoiceStatusText('正在模拟收音（当前浏览器未提供原生语音 API）…');
      simVoiceTimerRef.current = window.setTimeout(() => {
        setIsListening(false);
        applyParsedVoiceTranscript(phrase);
      }, 950);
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
        setVoiceStatusText('正在聆听… 试试说「买了两个苹果、一盒草莓和两根黄瓜」');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        if (recognitionRef.current !== recognition) return;
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript ?? '';
        }
        latestText = combined.trim();
        setVoiceTranscript(latestText);
      };

      recognition.onerror = () => {
        // 只处理当前这一次识别；旧实例的迟到回调不能清掉新实例
        if (recognitionRef.current !== null && recognitionRef.current !== recognition) return;
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceStatusText('麦克风未授权或环境静音，可直接点击下方口语例句体验');
      };

      recognition.onend = () => {
        if (recognitionRef.current !== null && recognitionRef.current !== recognition) return;
        setIsListening(false);
        if (recognitionRef.current === recognition) {
          recognitionRef.current = null;
        }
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
    }, 420);
  };

  const handleConfirmVoiceBatch = async () => {
    if (voiceDrafts.length === 0 || savingAdd) return;
    setSavingAdd(true);
    try {
      const draftsSnapshot = [...voiceDrafts];
      const settled = await Promise.allSettled(
        draftsSnapshot.map((draft) => {
          const matchedCatalog = ingredients.find((i) => i.name === draft.name);
          return addFridgeItem({
            ingredientId: matchedCatalog?.id,
            name: draft.name,
            category: draft.category,
            emoji: matchedCatalog?.emoji ?? draft.emoji,
            quantity: draft.unitTag,
            remainingDays: Math.max(1, draft.remainingDays),
            inputType: draft.inputType,
            productionDate: draft.inputType === 'seasoning' ? getTodayIsoDate() : undefined,
            shelfLifeDays:
              draft.inputType === 'seasoning' ? Math.max(30, draft.remainingDays) : undefined,
          });
        })
      );
      const failedDrafts = draftsSnapshot.filter((_, idx) => settled[idx].status === 'rejected');
      if (failedDrafts.length === 0) {
        showToast(`已一键存入 ${draftsSnapshot.length} 样食材到我的食材`, 'success');
        closeAddModal();
      } else {
        setVoiceDrafts(failedDrafts);
        const okCount = draftsSnapshot.length - failedDrafts.length;
        showToast(
          okCount > 0
            ? `已存入 ${okCount} 样，剩余 ${failedDrafts.length} 样保存失败请重试`
            : '批量存入失败，请检查网络后重试',
          'warning'
        );
      }
    } finally {
      setSavingAdd(false);
    }
  };

  const handlePhotoOrScanSimulate = (mode: 'photo' | 'scan', customPhotoHint?: string) => {
    if (simPhotoTimerRef.current) {
      window.clearTimeout(simPhotoTimerRef.current);
      simPhotoTimerRef.current = null;
    }
    setSimulatingMode(mode);
    const pool = SCAN_AND_PHOTO_PRESETS.filter((p) => p.mode === mode);
    const picked = pool[simCounter % pool.length];
    setSimCounter((c) => c + 1);

    simPhotoTimerRef.current = window.setTimeout(() => {
      simPhotoTimerRef.current = null;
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
    }, 520);
  };

  const computedSeasoningRemaining = useMemo(
    () => computeRemainingDaysFromProdDate(addProdDate, addShelfLife),
    [addProdDate, addShelfLife]
  );

  const handleConfirmAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingAdd) return;
    const cleanName = addName.trim();
    if (!cleanName) {
      if (voiceDrafts.length > 0) {
        await handleConfirmVoiceBatch();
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

    setSavingAdd(true);
    try {
      await addFridgeItem({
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
    } catch {
      // 保留录入抽屉以便重试
    } finally {
      setSavingAdd(false);
    }
  };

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

  const handleConfirmCustomIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCustom) return;
    const clean = customName.trim();
    if (!clean) {
      showToast('请输入食材名称', 'warning');
      return;
    }
    const inferred = inferIngredientCategory(clean);
    const finalCat = customCategoryOverride ? customCategory : inferred.category;
    const finalEmoji = customCategoryOverride ? customEmoji : inferred.emoji;
    setSavingCustom(true);
    try {
      const created = await addCustomIngredient({
        name: clean,
        category: finalCat,
        emoji: finalEmoji,
        defaultShelfDays: inferred.defaultShelfDays,
        nutritionHint: customNutritionHint.trim() || undefined,
      });
      if (customAlsoAddFridge && !fridgeNameSet.has(created.name)) {
        const isSeasoning = created.category === '调料';
        await addFridgeItem({
          ingredientId: created.id,
          name: created.name,
          category: created.category,
          emoji: created.emoji,
          remainingDays: isSeasoning
            ? created.defaultShelfDays
            : Math.min(30, Math.max(1, created.defaultShelfDays || 7)),
          inputType: isSeasoning ? 'seasoning' : 'fresh',
          productionDate: isSeasoning ? getTodayIsoDate() : undefined,
          shelfLifeDays: isSeasoning ? created.defaultShelfDays : undefined,
        });
      }
      setShowCustomModal(false);
    } catch {
      // 保留表单以便重试
    } finally {
      setSavingCustom(false);
    }
  };

  const getExpiryMeta = (days: number) => {
    if (days <= 2) {
      return {
        cls: 'bg-[#FDF0EA] text-[#C8643B]',
        text: days <= 0 ? EXPIRED_DAYS_LABEL : `剩 ${days} 天 · 优先消耗`,
      };
    }
    if (days <= 5) {
      return {
        cls: 'bg-[#F7EFE8] text-[#A45D41]',
        text: `剩 ${days} 天 · 趁新鲜`,
      };
    }
    return {
      cls: 'bg-[#E8EFE3] text-[#5B7350]',
      text: `预计保鲜 ${days} 天`,
    };
  };

  const getSliderFreshnessHint = (days: number) => {
    if (days <= 0) return { text: '已到期 · 请检查后尽快处理', cls: 'text-[#C8643B]' };
    if (days <= 2) return { text: '临期提醒 · 建议尽快做掉', cls: 'text-[#C8643B]' };
    if (days <= 6) return { text: '新鲜期 · 适合近几天吃', cls: 'text-[#A45D41]' };
    return { text: '状态良好 · 可安心存放', cls: 'text-[#5B7350]' };
  };

  const remainingLibraryCount = Math.max(0, filteredLibraryItems.length - displayedLibraryItems.length);

  return (
    <div className="relative flex flex-col h-full overflow-hidden bg-[#FAFAF6]">
      {/* 顶部栏：扁平单行切换「我的食材 | 食材大全」+ 搜索 + 含「水果」分类条 */}
      <header className="shrink-0 pt-safe px-4 pb-3 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 min-w-0 border-b border-transparent">
            <button
              type="button"
              onClick={() => handleSwitchSubTab('fridge')}
              className={`relative pb-1.5 text-[14px] whitespace-nowrap shrink-0 inline-flex items-baseline gap-1 transition-colors cursor-pointer ${
                activeSubTab === 'fridge'
                  ? 'font-bold text-[#42483F]'
                  : 'font-medium text-[#8A9185] hover:text-[#42483F]'
              }`}
            >
              <span>我的食材</span>
              <span
                className={`zf-num text-[11px] font-semibold ${
                  activeSubTab === 'fridge' ? 'text-[#5B7350]' : 'text-[#A2AA9C]'
                }`}
              >
                {fridgeItems.length}
              </span>
              {activeSubTab === 'fridge' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#5B7350]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSubTab('library')}
              className={`relative pb-1.5 text-[14px] whitespace-nowrap shrink-0 inline-flex items-baseline gap-1 transition-colors cursor-pointer ${
                activeSubTab === 'library'
                  ? 'font-bold text-[#42483F]'
                  : 'font-medium text-[#8A9185] hover:text-[#42483F]'
              }`}
            >
              <span>食材大全</span>
              <span
                className={`zf-num text-[11px] font-semibold ${
                  activeSubTab === 'library' ? 'text-[#5B7350]' : 'text-[#A2AA9C]'
                }`}
              >
                {ingredients.length}
              </span>
              {activeSubTab === 'library' && (
                <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-[#5B7350]" />
              )}
            </button>
          </div>

          {activeSubTab === 'library' ? (
            <button
              type="button"
              onClick={() => openCustomIngredientModal(searchQuery)}
              className="px-2.5 py-1 rounded-full bg-white border border-[#91A982]/45 text-[#5B7350] text-[11.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer hover:bg-[#E8EFE3]/60"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>自定义</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openAddModal('voice')}
              className="px-2.5 py-1 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-[11.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>详录</span>
            </button>
          )}
        </div>

        {/* 搜索框 */}
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#8A9185] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSubTab === 'fridge'
                ? '搜索我的冰箱食材，如：苹果、番茄、鸡胸肉…'
                : `搜索 ${ingredients.length}+ 食材图鉴，如：雪梨、草莓、无花果…`
            }
            className="w-full bg-white border border-[#E8EFE3] rounded-full pl-9 pr-8 py-2 text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none focus:border-[#91A982]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[#5C6657] flex items-center justify-center absolute right-2.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* 分类筛选条（含独立「水果」分类） */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            const isFruitTab = cat === '水果';
            return (
              <button
                key={cat}
                type="button"
                onClick={() => handleToggleCategory(cat)}
                className={`shrink-0 px-3 py-1 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  active
                    ? isFruitTab
                      ? 'bg-[#E99A68] text-white shadow-xs'
                      : 'bg-[#42483F] text-white shadow-xs'
                    : isFruitTab
                      ? 'bg-[#FDF1E8] text-[#A45D41] hover:bg-[#F7E3D2]'
                      : 'bg-[#E8EFE3]/85 text-[#5C6657] hover:bg-[#DCE7D5]'
                }`}
              >
                {cat !== '全部' && <span className="text-[11px] leading-none">{CATEGORY_EMOJI_MAP[cat]}</span>}
                <span>{cat}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* 主滚动区 */}
      <div
        className={`flex-1 overflow-y-auto px-4 pt-3 space-y-3 no-scrollbar ${
          activeSubTab === 'fridge' ? 'pb-36' : 'pb-28'
        }`}
      >
        {activeSubTab === 'fridge' ? (
          <>
            {/* 临期提醒横幅 */}
            {profile.privacyPrefs?.expiryAlerts !== false && expiringItems.length > 0 && (
              <button
                type="button"
                onClick={() => setOnlyExpiring((v) => !v)}
                className={`w-full text-left rounded-[16px] px-3.5 py-2.5 border flex items-center justify-between gap-2.5 cursor-pointer transition-colors ${
                  onlyExpiring
                    ? 'bg-[#FDF0EA] border-[#E99A68] text-[#A45D41]'
                    : 'bg-[#F7EFE8] border-[#E99A68]/35 text-[#A45D41]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-[#E99A68] shrink-0" />
                  <div className="min-w-0">
                    <div className="zf-num text-[12.5px] font-bold">
                      注意：{expiringItems.length} 样食材临近保质期
                    </div>
                    <div className="text-[11px] text-[#8A6955] truncate">
                      {expiringItems.map((i) => `${i.name}(${i.remainingDays <= 0 ? EXPIRED_DAYS_LABEL : `剩${i.remainingDays}天`})`).join(' · ')}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-[10.5px] font-semibold px-2.5 py-1 rounded-full bg-white text-[#C8643B] border border-[#E99A68]/30">
                  {onlyExpiring ? '显示全部' : '只看临期'}
                </span>
              </button>
            )}

            {/* 我的食材列表 */}
            {filteredFridgeItems.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-6 text-center space-y-3">
                <Refrigerator className="w-8 h-8 mx-auto text-[#91A982]" strokeWidth={1.6} />
                <div>
                  <div className="text-[14px] font-bold text-[#42483F]">
                    {onlyExpiring
                      ? '当前筛选暂无临期食材'
                      : hasActiveFilter
                        ? '没有找到匹配的冰箱食材'
                        : '我的冰箱还是空的'}
                  </div>
                  <p className="text-[12px] text-[#8A9185] mt-1">
                    {hasActiveFilter
                      ? '可以重置筛选条件，或在下方对话框直接语音/打字录入'
                      : '试试在底部对话框输入“苹果2个、番茄3个”或点麦克风语音录入吧'}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2 pt-1">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-3.5 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重置筛选</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openAddModal('voice')}
                    className="px-4 py-2 rounded-full bg-[#91A982] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>语音 / 快速录入</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-0.5 text-[11px] text-[#8A9185]">
                  <span>冰箱库存</span>
                  <span className="zf-num">共 {filteredFridgeItems.length} 样</span>
                </div>

                {filteredFridgeItems.map((item) => {
                  const meta = getExpiryMeta(item.remainingDays);
                  const inBasket = basketNames.includes(item.name);
                  const catBadge = CATEGORY_BADGE_STYLE[item.category] ?? 'bg-[#E8EFE3] text-[#5B7350]';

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
                      className={`bg-white rounded-[18px] p-3 border flex items-center gap-3 cursor-pointer shadow-[0_2px_8px_rgba(66,72,63,0.03)] hover:border-[#91A982]/60 transition-all ${
                        item.remainingDays <= 2 ? 'border-[#E99A68]/55' : 'border-[#E8EFE3]'
                      }`}
                    >
                      <div
                        className={`w-11 h-11 rounded-[14px] flex items-center justify-center text-xl shrink-0 ${
                          item.category === '水果' ? 'bg-[#FDF1E8]' : 'bg-[#E8EFE3]/65'
                        }`}
                      >
                        {item.emoji}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[14px] font-bold text-[#42483F] truncate">
                            {item.name}
                          </span>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${catBadge}`}>
                            {item.category}
                          </span>
                          {item.quantity?.trim() && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063] shrink-0">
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
                            title="点击调整保质期"
                            className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full cursor-pointer ${meta.cls}`}
                          >
                            {meta.text}
                          </button>
                        </div>
                      </div>

                      {/* 右侧操作：编辑保质期 + 加菜篮 */}
                      <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`调整${item.name}保质期`}
                          onClick={() => openEditModal(item)}
                          className="w-7 h-7 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3] text-[#5C6657] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`把${item.name}加入菜篮子`}
                          onClick={() => handleToggleBasketWithFeedback(item.name)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                            inBasket
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#E8EFE3] text-[#5B7350] hover:bg-[#DCE7D5]'
                          }`}
                        >
                          {inBasket ? '已在篮' : '+菜篮'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* Tab 2：食材大全（含独立水果分类与全部食谱快查） */
          <>
            <div className="flex items-center justify-between gap-2 pb-1 text-[11.5px] text-[#8A9185]">
              <span>全部食材</span>
              <span className="zf-num font-semibold text-[#5B7350]">
                共 {filteredLibraryItems.length} 种
              </span>
            </div>

            {filteredLibraryItems.length === 0 ? (
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-6 text-center space-y-3">
                <BookOpen className="w-8 h-8 mx-auto text-[#91A982]" strokeWidth={1.6} />
                <div>
                  <div className="text-[14px] font-bold text-[#42483F]">
                    食材大全暂未找到「{searchQuery || selectedCategory}」
                  </div>
                  <p className="text-xs text-[#8A9185] mt-1">
                    可以重置筛选条件，或一键将该食材自定义收录进专属图鉴
                  </p>
                </div>
                <div className="flex items-center justify-center flex-wrap gap-2 pt-1">
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-3.5 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>重置筛选</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openCustomIngredientModal(searchQuery)}
                    className="px-4 py-2 rounded-full bg-[#91A982] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{searchQuery.trim() ? `添加「${searchQuery.trim()}」` : '自定义添加食材'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {displayedLibraryItems.map((ing) => {
                    const inBasket = basketNames.includes(ing.name);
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
                        className={`bg-white rounded-[14px] p-2.5 border flex flex-col items-center justify-between gap-2 cursor-pointer shadow-[0_1px_6px_rgba(66,72,63,0.03)] transition-all hover:border-[#91A982]/60 ${
                          inBasket ? 'border-[#91A982] bg-[#F7FAF5]' : 'border-[#E8EFE3]'
                        }`}
                      >
                        <div className="w-full flex flex-col items-center text-center">
                          <div
                            className={`w-10 h-10 rounded-[12px] flex items-center justify-center text-xl shrink-0 ${
                              ing.category === '水果' ? 'bg-[#FDF1E8]' : 'bg-[#E8EFE3]/65'
                            }`}
                          >
                            {ing.emoji}
                          </div>
                          <h3 className="w-full text-[13px] font-bold text-[#42483F] truncate mt-1.5 leading-snug">
                            {ing.name}
                          </h3>
                          {recipeCount > 0 && (
                            <span className="zf-num text-[10px] font-medium text-[#6E8760] mt-0.5 leading-none">
                              {recipeCount}道菜
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleBasketWithFeedback(ing.name);
                          }}
                          aria-label={inBasket ? `将${ing.name}移出菜篮` : `把${ing.name}加入菜篮`}
                          className={`w-full py-1.5 px-2 rounded-full text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                            inBasket
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#E8EFE3] text-[#5B7350] hover:bg-[#DCE7D5]'
                          }`}
                        >
                          {inBasket ? '✓ 已在篮' : '+篮子'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {remainingLibraryCount > 0 && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setVisibleLibraryCount((c) => c + LIBRARY_PAGE_SIZE)}
                      className="flex-1 py-2.5 rounded-full bg-white border border-[#E8EFE3] text-[#42483F] text-xs font-semibold cursor-pointer"
                    >
                      加载更多食材（剩余 {remainingLibraryCount} 种）
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleLibraryCount(filteredLibraryItems.length)}
                      className="px-4 py-2.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-xs font-bold cursor-pointer"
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

      {/* 悬浮菜篮子图标（源自 zhangfan-chef image_0077c50c.png，点击管理菜篮或直达烹饪实验台） */}
      <button
        type="button"
        onClick={() => setShowBasketDrawer(true)}
        aria-label={`悬浮菜篮子，已选 ${basketNames.length} 样食材`}
        className={`absolute left-3.5 z-30 w-[68px] h-[62px] bg-transparent border-0 p-0 cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95 ${
          activeSubTab === 'fridge' ? 'bottom-[74px]' : 'bottom-4'
        } ${basketBouncing ? 'scale-115 -translate-y-1.5' : ''}`}
      >
        <div className="relative w-full h-full flex items-center justify-center">
          <img
            src={VEGETABLE_BASKET_IMG}
            alt="悬浮菜篮子"
            draggable={false}
            style={{
              filter: 'drop-shadow(0 5px 11px rgba(66, 72, 63, 0.22))',
            }}
            className="w-full h-full object-contain pointer-events-none select-none"
          />
          <span className="zf-num absolute -top-0.5 -right-0.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#E99A68] text-white text-[10.5px] font-bold flex items-center justify-center shadow-sm border border-white">
            {basketNames.length}
          </span>
        </div>
      </button>

      {/* 底部固定 AI 对话式食材录入栏（仅在「我的食材」展示：打字 / 拍照 / 语音一键解析） */}
      {activeSubTab === 'fridge' && (
        <div className="absolute bottom-2 inset-x-3 z-20">
          <input
            ref={quickPhotoInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                openAddModal('photo');
                handlePhotoOrScanSimulate('photo', `已识别照片「${file.name.slice(0, 10)}」`);
              }
            }}
          />
          <form
            onSubmit={handleQuickDialogSubmit}
            className="bg-white border border-[#DCE5D5] rounded-full shadow-[0_6px_22px_rgba(66,72,63,0.10)] px-2 py-1.5 flex items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => quickPhotoInputRef.current?.click()}
              aria-label="拍照识别食材"
              title="拍照识别食材"
              className="w-9 h-9 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3] text-[#5C6657] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>

            <input
              type="text"
              value={quickDialogText}
              onChange={(e) => setQuickDialogText(e.target.value)}
              placeholder="说或输入食材，如：苹果2个、番茄3个…"
              className="flex-1 min-w-0 bg-transparent px-1 py-1 text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none"
            />

            <button
              type="button"
              onClick={() => openAddModal('voice')}
              aria-label="语音或扫码录入食材"
              title="语音录入 / 条码扫描"
              className="w-9 h-9 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Mic className="w-4 h-4" />
            </button>

            <button
              type="submit"
              disabled={!quickDialogText.trim() || savingQuick}
              aria-label="发送录入食材"
              className="w-9 h-9 rounded-full bg-[#91A982] hover:bg-[#829b72] disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* 菜篮子快捷管理抽屉 */}
      {showBasketDrawer && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
          onClick={() => setShowBasketDrawer(false)}
        >
          <div
            className="w-full max-h-[78%] flex flex-col overflow-hidden animate-zf-pop bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex justify-center pt-2.5 pb-1 bg-white">
              <span className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
            </div>

            <div className="px-4 pt-1 pb-3 bg-white border-b border-[#E8EFE3] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src={VEGETABLE_BASKET_IMG}
                  alt=""
                  className="w-9 h-8 object-contain shrink-0"
                />
                <div>
                  <h3 className="text-[16px] font-bold text-[#42483F]">
                    我的菜篮子（已选 {basketNames.length} 样）
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭菜篮子"
                onClick={() => setShowBasketDrawer(false)}
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 no-scrollbar">
              {basketNames.length === 0 ? (
                <div className="bg-white rounded-[18px] border border-[#E8EFE3] p-4 text-center text-xs text-[#8A9185]">
                  菜篮子空空的，点下方「我的食材」快速放几样进去吧
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-[#42483F]">本顿准备下锅的食材</span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await clearBasket();
                          showToast('已清空菜篮子', 'info');
                        } catch {
                          // 错误提示已在 AppContext 内统一弹出
                        }
                      }}
                      className="text-[11px] font-semibold text-[#C8643B] cursor-pointer"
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
                          onClick={() => void toggleBasketItem(name).catch(() => {})}
                          className="px-2.5 py-1 rounded-full bg-[#91A982] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <span>{matched?.emoji ?? '🥗'}</span>
                          <span>{name}</span>
                          <X className="w-3 h-3 opacity-85" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {fridgeItems.length > 0 && (
                <div>
                  <div className="text-xs font-bold text-[#42483F] mb-2">
                    从「我的食材」一键加减
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {fridgeItems.map((item) => {
                      const selected = basketNames.includes(item.name);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => void toggleBasketItem(item.name).catch(() => {})}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer border transition-colors ${
                            selected
                              ? 'bg-[#91A982] text-white border-[#91A982]'
                              : 'bg-white text-[#42483F] border-[#E8EFE3]'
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

            <div className="shrink-0 px-4 py-3 pb-safe bg-white border-t border-[#E8EFE3] grid grid-cols-2 gap-2">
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
                className="py-2.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-bold cursor-pointer"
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
                className="py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                去实验厨房搭配
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 半屏食材对应食谱快看弹窗（不限 3 道，展示全部可做菜谱） */}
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
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
          onClick={() => setEditingItem(null)}
        >
          <div
            className="w-full bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-2xl p-4 pt-2 pb-safe space-y-4 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pb-0.5">
              <span className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
            </div>

            <div className="flex items-center justify-between pb-2.5 border-b border-[#E8EFE3]">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">{editingItem.emoji}</span>
                <div>
                  <h3 className="text-[16px] font-bold text-[#42483F]">
                    调整「{editingItem.name}」保质期
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭编辑弹窗"
                onClick={() => setEditingItem(null)}
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#42483F]">保质期调整方式</span>
                <div className="flex gap-1 bg-[#E8EFE3] p-0.5 rounded-full">
                  <button
                    type="button"
                    onClick={() => setEditUseDateMode(false)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      !editUseDateMode ? 'bg-white text-[#42483F] shadow-xs' : 'text-[#687063]'
                    }`}
                  >
                    拖动天数
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditUseDateMode(true)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                      editUseDateMode ? 'bg-white text-[#42483F] shadow-xs' : 'text-[#687063]'
                    }`}
                  >
                    包装日期
                  </button>
                </div>
              </div>

              {!editUseDateMode ? (
                <div className="bg-white rounded-[18px] border border-[#E8EFE3] p-3.5 space-y-2.5">
                  <div className="flex items-end justify-between gap-2">
                    <div>
                      <div
                        className={`text-[11.5px] font-bold ${getSliderFreshnessHint(editDays).cls}`}
                      >
                        {getSliderFreshnessHint(editDays).text}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="减少一天"
                        onClick={() => setEditDays((d) => Math.max(0, d - 1))}
                        className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#42483F] text-sm font-bold flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        className={`zf-num min-w-[54px] text-center text-lg font-bold ${
                          editDays <= 2 ? 'text-[#C8643B]' : 'text-[#5B7350]'
                        }`}
                      >
                        {formatRemainingDaysText(editDays)}
                      </span>
                      <button
                        type="button"
                        aria-label="增加一天"
                        onClick={() => setEditDays((d) => Math.min(30, d + 1))}
                        className="w-7 h-7 rounded-full bg-[#E8EFE3] text-[#42483F] text-sm font-bold flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={30}
                    value={Math.min(30, Math.max(0, editDays))}
                    onChange={(e) => setEditDays(Number(e.target.value))}
                    className="w-full accent-[#91A982] cursor-pointer"
                  />

                  <div className="grid grid-cols-5 gap-1.5">
                    {SHELF_QUICK_TICKS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setEditDays(preset)}
                        className={`zf-num py-1.5 rounded-full text-[11px] font-semibold cursor-pointer border ${
                          editDays === preset
                            ? 'bg-[#91A982] border-[#91A982] text-white'
                            : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
                        }`}
                      >
                        {preset}天
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-[18px] border border-[#E8EFE3] p-3.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-[#687063] block mb-1">
                      生产日期
                    </label>
                    <input
                      type="date"
                      value={editProdDate}
                      onChange={(e) => setEditProdDate(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-xl bg-[#FAFAF6] border border-[#E8EFE3] text-xs text-[#42483F] focus:outline-none focus:border-[#91A982]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[#687063] block mb-1">
                      保质期（天）
                    </label>
                    <input
                      type="number"
                      min={7}
                      max={1095}
                      value={editShelfLife}
                      onChange={(e) => setEditShelfLife(Math.max(7, Number(e.target.value) || 30))}
                      className="zf-num w-full h-9 px-2.5 rounded-xl bg-[#FAFAF6] border border-[#E8EFE3] text-xs text-[#42483F] focus:outline-none focus:border-[#91A982]"
                    />
                  </div>
                  <div className="col-span-2 px-3 py-1.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-medium">
                    按今日日期自动推算：预计剩余{' '}
                    <strong className="zf-num">{formatRemainingDaysText(computedEditSeasoningDays)}</strong>
                  </div>
                </div>
              )}

              <div className="bg-white rounded-[16px] border border-[#E8EFE3] px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowEditUnitPicker((v) => !v)}
                  className="w-full flex items-center justify-between text-xs text-[#5C6657] cursor-pointer"
                >
                  <span>
                    轻量份量备注（选填）
                    {editUnitTag ? `：${editUnitTag}` : '：未标注'}
                  </span>
                  {showEditUnitPicker ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showEditUnitPicker && (
                  <div className="mt-2 pt-2 border-t border-[#E8EFE3] flex flex-wrap gap-1.5">
                    {COMMON_UNIT_OPTIONS.slice(0, 8).map((opt) => {
                      const tagValue = `1 ${opt.unit}`;
                      const active = editUnitTag === tagValue;
                      return (
                        <button
                          key={opt.unit}
                          type="button"
                          onClick={() => setEditUnitTag(active ? '' : tagValue)}
                          className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer border ${
                            active
                              ? 'bg-[#91A982] border-[#91A982] text-white'
                              : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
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
                        className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold bg-[#FCECE8] text-[#C8643B] cursor-pointer"
                      >
                        清除
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingEdit}
                onClick={async () => {
                  if (savingEdit) return;
                  setSavingEdit(true);
                  try {
                    await removeFridgeItem(editingItem.id);
                    setEditingItem(null);
                  } catch {
                    // 保留抽屉以便重试
                  } finally {
                    setSavingEdit(false);
                  }
                }}
                className="flex items-center justify-center gap-1 px-4 py-2.5 rounded-full bg-[#FCECE8] text-[#C8643B] text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>吃完了/移除</span>
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveEdit}
                className="flex-1 py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs font-bold cursor-pointer shadow-xs disabled:opacity-50"
              >
                {savingEdit ? '保存中…' : '保存保质期'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 语音 / 拍照 / 扫码高级录入抽屉 */}
      {showAddModal && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
          onClick={closeAddModal}
        >
          <div
            className="w-full max-h-[90%] flex flex-col overflow-hidden animate-zf-pop bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shrink-0 flex justify-center pt-2.5 pb-1 bg-white">
              <span className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
            </div>

            <div className="shrink-0 px-4 pt-1 pb-3 bg-white border-b border-[#E8EFE3] flex items-center justify-between">
              <div>
                <h3 className="text-[16px] font-bold text-[#42483F]">录入到「我的食材」</h3>
              </div>
              <button
                type="button"
                aria-label="关闭录入抽屉"
                onClick={closeAddModal}
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="shrink-0 px-4 py-2 bg-white border-b border-[#E8EFE3] grid grid-cols-3 gap-1.5">
              {[
                { id: 'voice' as const, label: '语音录入', Icon: Mic },
                { id: 'photo' as const, label: '拍照识别', Icon: Camera },
                { id: 'scan' as const, label: '扫码录入', Icon: ScanBarcode },
              ].map(({ id, label, Icon }) => {
                const active = entryTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      stopVoiceCapture();
                      setEntryTab(id);
                    }}
                    className={`py-2 px-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#91A982] border-[#91A982] text-white'
                        : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleConfirmAdd}
              className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 no-scrollbar"
            >
              {entryTab === 'voice' && (
                <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleStartVoiceCapture}
                      className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer text-white ${
                        isListening
                          ? 'bg-[#D96B52] animate-pulse ring-4 ring-[#D96B52]/20'
                          : 'bg-[#91A982] ring-4 ring-[#91A982]/20'
                      }`}
                    >
                      {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[#42483F]">
                          {isListening ? '正在听你说食材…（点此停止）' : '一手拿菜，动嘴一键录入'}
                        </span>
                        <span className="text-[9.5px] px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] font-semibold">
                          {speechSupported ? '支持真实语音' : '仿真语音'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A9185] mt-0.5 leading-snug">
                        {voiceStatusText ||
                          '试试说出“买了两个苹果、一盒草莓和两根黄瓜”，系统会自动归类到水果与鲜蔬'}
                      </p>
                    </div>
                  </div>

                  {voiceTranscript && (
                    <div className="px-3 py-2 rounded-[14px] bg-[#E8EFE3] text-[#42483F] text-xs flex items-center justify-between gap-2">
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

                  <div>
                    <div className="text-[10.5px] font-semibold text-[#8A9185] mb-1.5">
                      快捷口语例句（点一句立刻体验自动归类）
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {VOICE_EXAMPLE_PHRASES.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          onClick={() => handleVoiceExampleTap(phrase)}
                          className="px-2.5 py-1 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3] border border-[#E8EFE3] text-[11px] text-[#5C6657] font-medium cursor-pointer text-left"
                        >
                          “{phrase}”
                        </button>
                      ))}
                    </div>
                  </div>

                  {voiceDrafts.length > 0 && (
                    <div className="pt-3 border-t border-[#E8EFE3] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#42483F] flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5 text-[#E99A68]" />
                          识别预览（{voiceDrafts.length} 样已自动归类）
                        </span>
                        <button
                          type="button"
                          onClick={() => setVoiceDrafts([])}
                          className="text-[11px] text-[#8A9185] cursor-pointer"
                        >
                          清空预览
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        {voiceDrafts.map((draft) => (
                          <div
                            key={draft.id}
                            className="px-2.5 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-lg shrink-0">{draft.emoji}</span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-[#42483F]">
                                    {draft.name}
                                  </span>
                                  <span
                                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                      CATEGORY_BADGE_STYLE[draft.category]
                                    }`}
                                  >
                                    {draft.category}
                                  </span>
                                  {draft.unitTag && (
                                    <span className="text-[10px] text-[#8A9185]">{draft.unitTag}</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1.5 mt-1">
                                  <span className="text-[10px] text-[#8A9185]">保质期：</span>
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
                                      className={`zf-num px-2 py-0.5 rounded-full text-[10px] cursor-pointer border ${
                                        draft.remainingDays === d
                                          ? 'bg-[#91A982] border-[#91A982] text-white'
                                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                                      }`}
                                    >
                                      {d}天
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`移除${draft.name}`}
                              onClick={() =>
                                setVoiceDrafts((prev) => prev.filter((it) => it.id !== draft.id))
                              }
                              className="p-1 text-[#8A9185] cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={handleConfirmVoiceBatch}
                        className="w-full py-2.5 rounded-full bg-[#91A982] hover:bg-[#829b72] text-white text-xs font-bold cursor-pointer"
                      >
                        一键存入全部（{voiceDrafts.length} 样）到我的食材
                      </button>
                    </div>
                  )}
                </div>
              )}

              {entryTab === 'photo' && (
                <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[#42483F]">拍照识食材</div>
                    </div>
                    <label className="px-3.5 py-1.5 rounded-full bg-[#91A982] text-white text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5" />
                      <span>选图/拍照</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            handlePhotoOrScanSimulate(
                              'photo',
                              `已识别照片「${file.name.slice(0, 10)}」`
                            );
                          }
                        }}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    disabled={simulatingMode !== null}
                    onClick={() => handlePhotoOrScanSimulate('photo')}
                    className="w-full py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-xs font-semibold cursor-pointer"
                  >
                    {simulatingMode === 'photo' ? '正在视觉识别中…' : '体验拍照识别示例（自动填表）'}
                  </button>
                </div>
              )}

              {entryTab === 'scan' && (
                <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-2.5">
                  <div>
                    <div className="text-xs font-bold text-[#42483F]">条码扫码录入</div>
                  </div>
                  <button
                    type="button"
                    disabled={simulatingMode !== null}
                    onClick={() => handlePhotoOrScanSimulate('scan')}
                    className="w-full py-2.5 rounded-full bg-[#91A982] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ScanBarcode
                      className={`w-4 h-4 ${simulatingMode === 'scan' ? 'animate-pulse' : ''}`}
                    />
                    <span>{simulatingMode === 'scan' ? '正在扫描条码…' : '模拟扫描商品条码'}</span>
                  </button>
                </div>
              )}

              {/* 单项补全与自动归类 */}
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-3">
                <div>
                  <label className="text-xs font-bold text-[#42483F] block mb-1.5">
                    食材名称（输入即自动归类）
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="w-10 h-10 rounded-[14px] bg-[#E8EFE3]/70 flex items-center justify-center text-lg shrink-0">
                      {addEmoji}
                    </span>
                    <input
                      type="text"
                      value={addName}
                      onChange={(e) => {
                        setAddName(e.target.value);
                        setCategoryManualOverride(false);
                      }}
                      placeholder="输入食材名，如：苹果、草莓、黄瓜、鸡胸肉…"
                      className="flex-1 h-10 px-3 rounded-xl bg-[#FAFAF6] border border-[#E8EFE3] text-sm text-[#42483F] focus:outline-none focus:border-[#91A982]"
                    />
                  </div>
                </div>

                <div className="px-3 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs min-w-0 text-[#5C6657]">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#91A982]" />
                    <span className="truncate">
                      系统已自动归类为：
                      <strong className="ml-0.5 text-[#42483F]">
                        {addCategory} {addEmoji}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCategoryPicker((v) => !v)}
                    className="text-[11px] font-bold text-[#5B7350] shrink-0 inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>修改分类</span>
                    {showCategoryPicker ? (
                      <ChevronUp className="w-3 h-3" />
                    ) : (
                      <ChevronDown className="w-3 h-3" />
                    )}
                  </button>
                </div>

                {showCategoryPicker && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_INGREDIENT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setCategoryManualOverride(true);
                          setAddCategory(cat);
                          setAddEmoji(CATEGORY_EMOJI_MAP[cat]);
                          setAddInputType(cat === '调料' ? 'seasoning' : 'fresh');
                        }}
                        className={`py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                          addCategory === cat
                            ? 'bg-[#91A982] border-[#91A982] text-white'
                            : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
                        }`}
                      >
                        {CATEGORY_EMOJI_MAP[cat]} {cat}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 保质期滑动条 */}
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#42483F]">保质期（拖动滑块随手调）</span>
                  <div className="flex gap-1 bg-[#E8EFE3] p-0.5 rounded-full">
                    <button
                      type="button"
                      onClick={() => setAddInputType('fresh')}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                        addInputType === 'fresh' ? 'bg-white text-[#42483F]' : 'text-[#687063]'
                      }`}
                    >
                      生鲜滑块
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddInputType('seasoning')}
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                        addInputType === 'seasoning' ? 'bg-white text-[#42483F]' : 'text-[#687063]'
                      }`}
                    >
                      包装日期
                    </button>
                  </div>
                </div>

                {addInputType === 'fresh' ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className={`font-semibold ${getSliderFreshnessHint(addRemainingDays).cls}`}>
                        {getSliderFreshnessHint(addRemainingDays).text}
                      </span>
                      <span
                        className={`zf-num text-base font-bold ${
                          addRemainingDays <= 2 ? 'text-[#C8643B]' : 'text-[#5B7350]'
                        }`}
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
                      className="w-full accent-[#91A982] cursor-pointer"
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
                          className={`zf-num py-1 rounded-full text-[11px] font-semibold cursor-pointer border ${
                            addRemainingDays === d
                              ? 'bg-[#91A982] border-[#91A982] text-white'
                              : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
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
                      <label className="text-[11px] font-semibold text-[#687063] block mb-1">
                        生产日期
                      </label>
                      <input
                        type="date"
                        value={addProdDate}
                        onChange={(e) => setAddProdDate(e.target.value)}
                        className="w-full h-9 px-2.5 rounded-xl bg-[#FAFAF6] border border-[#E8EFE3] text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#687063] block mb-1">
                        保质期（天）
                      </label>
                      <input
                        type="number"
                        min={7}
                        max={1095}
                        value={addShelfLife}
                        onChange={(e) => setAddShelfLife(Math.max(7, Number(e.target.value) || 30))}
                        className="zf-num w-full h-9 px-2.5 rounded-xl bg-[#FAFAF6] border border-[#E8EFE3] text-xs"
                      />
                    </div>
                    <div className="col-span-2 px-3 py-1.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-medium">
                      按今日动态推算：预计剩余保质期约{' '}
                      <strong className="zf-num">{formatRemainingDaysText(computedSeasoningRemaining)}</strong>
                    </div>
                  </div>
                )}
              </div>

              {/* 快捷单位点选 */}
              <div className="bg-white rounded-[20px] border border-[#E8EFE3] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#42483F]">份量参考（选填）</span>
                  {addUnit ? (
                    <button
                      type="button"
                      onClick={() => setAddUnit('')}
                      className="text-[11px] font-semibold text-[#8A9185] cursor-pointer"
                    >
                      已选：{addUnitCount} {addUnit} · 清除
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#8A9185]">可跳过</span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {COMMON_UNIT_OPTIONS.slice(0, 9).map((opt) => {
                    const active = addUnit === opt.unit;
                    const subText = opt.label.includes('·') ? opt.label.split('·')[1].trim() : opt.hint;
                    return (
                      <button
                        key={opt.unit}
                        type="button"
                        onClick={() => setAddUnit(active ? '' : opt.unit)}
                        className={`px-2.5 py-1.5 rounded-[14px] text-left flex flex-col items-start gap-0.5 cursor-pointer border ${
                          active
                            ? 'bg-[#91A982] border-[#91A982] text-white'
                            : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#42483F]'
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
                  <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                    <span className="text-[11px] text-[#687063] shrink-0">大概份量：</span>
                    {['半', '1', '2', '3', '5'].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setAddUnitCount(cnt)}
                        className={`zf-num px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer border ${
                          addUnitCount === cnt
                            ? 'bg-[#91A982] border-[#91A982] text-white'
                            : 'bg-[#FAFAF6] border-[#E8EFE3] text-[#5C6657]'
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
                disabled={savingAdd}
                className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#829b72] disabled:opacity-50 text-white text-xs font-bold cursor-pointer mb-2 shadow-xs"
              >
                {savingAdd
                  ? '正在保存…'
                  : addName.trim()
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
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade bg-[#42483F]/35 backdrop-blur-[2px]"
          onClick={() => setShowCustomModal(false)}
        >
          <div
            className="w-full bg-[#FAFAF6] rounded-t-[26px] border-t border-[#E8EFE3] shadow-2xl p-4 pt-2 pb-safe space-y-3.5 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pb-0.5">
              <span className="w-10 h-1 rounded-full bg-[#DCE5D5]" />
            </div>

            <div className="flex items-center justify-between pb-2.5 border-b border-[#E8EFE3]">
              <div>
                <h3 className="text-[16px] font-bold text-[#42483F]">自定义添加食材到图鉴</h3>
              </div>
              <button
                type="button"
                aria-label="关闭自定义添加弹窗"
                onClick={() => setShowCustomModal(false)}
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCustomIngredient} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-[#42483F] block mb-1.5">食材名称</label>
                <div className="flex items-center gap-2">
                  <span className="w-10 h-10 rounded-[14px] bg-[#E8EFE3]/70 flex items-center justify-center text-lg shrink-0">
                    {customEmoji}
                  </span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => {
                      setCustomName(e.target.value);
                      setCustomCategoryOverride(false);
                    }}
                    placeholder="如：红心芭乐、百香果、折耳根…"
                    className="flex-1 h-10 px-3 rounded-xl bg-white border border-[#E8EFE3] text-sm text-[#42483F] focus:outline-none focus:border-[#91A982]"
                  />
                </div>
              </div>

              <div className="px-3 py-2 rounded-[14px] bg-white border border-[#E8EFE3] flex items-center justify-between gap-2">
                <span className="text-xs text-[#5C6657]">
                  系统已自动归类为：
                  <strong className="text-[#42483F]">
                    {customCategory} {customEmoji}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCustomCategoryPicker((v) => !v)}
                  className="text-[11px] font-bold text-[#5B7350] cursor-pointer"
                >
                  修改分类
                </button>
              </div>

              {showCustomCategoryPicker && (
                <div className="grid grid-cols-3 gap-1.5">
                  {ALL_INGREDIENT_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCustomCategoryOverride(true);
                        setCustomCategory(cat);
                        setCustomEmoji(CATEGORY_EMOJI_MAP[cat]);
                      }}
                      className={`py-1.5 rounded-full text-xs font-semibold cursor-pointer border ${
                        customCategory === cat
                          ? 'bg-[#91A982] border-[#91A982] text-white'
                          : 'bg-white border-[#E8EFE3] text-[#5C6657]'
                      }`}
                    >
                      {CATEGORY_EMOJI_MAP[cat]} {cat}
                    </button>
                  ))}
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-[#42483F] block mb-1">
                  风味 / 营养简述（选填）
                </label>
                <input
                  type="text"
                  value={customNutritionHint}
                  onChange={(e) => setCustomNutritionHint(e.target.value)}
                  placeholder="例如：香甜多汁，富含维 C，生吃甜品皆宜"
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E8EFE3] text-xs text-[#42483F] focus:outline-none focus:border-[#91A982]"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[#5C6657] cursor-pointer">
                <input
                  type="checkbox"
                  checked={customAlsoAddFridge}
                  onChange={(e) => setCustomAlsoAddFridge(e.target.checked)}
                  className="accent-[#91A982]"
                />
                <span>同时加入到「我的食材（我的冰箱）」</span>
              </label>

              <button
                type="submit"
                disabled={savingCustom}
                className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#829b72] disabled:opacity-50 text-white text-xs font-bold cursor-pointer shadow-xs"
              >
                {savingCustom ? '正在保存…' : '保存到食材大全'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IngredientsPage;
