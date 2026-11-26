import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Mic,
  Pencil,
  Plus,
  Refrigerator,
  ScanBarcode,
  Search,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { IngredientRecipeModal } from '../components/kitchen/IngredientRecipeModal';
import type { FridgeItem, IngredientCategory } from '../types';

const CATEGORIES: Array<'全部' | IngredientCategory> = ['全部', '鲜蔬', '肉蛋', '水产', '主食', '调料'];

const CATEGORY_EMOJI_MAP: Record<IngredientCategory, string> = {
  鲜蔬: '🥬',
  肉蛋: '🥩',
  水产: '🐟',
  主食: '🍚',
  调料: '🫙',
};

const SMART_SIMULATION_PRESETS: Array<{
  mode: 'scan' | 'photo' | 'voice';
  label: string;
  name: string;
  category: IngredientCategory;
  emoji: string;
  quantity: string;
  remainingDays: number;
  inputType: 'fresh' | 'seasoning';
  productionDate?: string;
  shelfLifeDays?: number;
}> = [
  {
    mode: 'scan',
    label: '条码识别：有机生抽 500ml',
    name: '生抽',
    category: '调料',
    emoji: '🫙',
    quantity: '1 瓶',
    remainingDays: 180,
    inputType: 'seasoning',
    productionDate: '2026-10-01',
    shelfLifeDays: 180,
  },
  {
    mode: 'scan',
    label: '条码识别：即食燕麦片',
    name: '燕麦片',
    category: '主食',
    emoji: '🥣',
    quantity: '1 袋',
    remainingDays: 90,
    inputType: 'seasoning',
    productionDate: '2026-10-15',
    shelfLifeDays: 90,
  },
  {
    mode: 'photo',
    label: '拍照识别：新鲜牛油果',
    name: '牛油果',
    category: '鲜蔬',
    emoji: '🥑',
    quantity: '2 个',
    remainingDays: 3,
    inputType: 'fresh',
  },
  {
    mode: 'photo',
    label: '拍照识别：新鲜鲈鱼',
    name: '鲈鱼',
    category: '水产',
    emoji: '🐟',
    quantity: '1 条',
    remainingDays: 1,
    inputType: 'fresh',
  },
  {
    mode: 'voice',
    label: '语音识别：“买了 2 只鲜嫩鸡腿肉放 2 天”',
    name: '鸡腿肉',
    category: '肉蛋',
    emoji: '🍖',
    quantity: '2 只',
    remainingDays: 2,
    inputType: 'fresh',
  },
  {
    mode: 'voice',
    label: '语音识别：“刚买了 1 个贝贝南瓜”',
    name: '贝贝南瓜',
    category: '鲜蔬',
    emoji: '🎃',
    quantity: '1 个',
    remainingDays: 10,
    inputType: 'fresh',
  },
];

export const IngredientsPage: React.FC = () => {
  const {
    fridgeItems,
    ingredients,
    recipes,
    basketNames,
    toggleBasketItem,
    addFridgeItem,
    updateFridgeItem,
    removeFridgeItem,
    navigate,
    showToast,
  } = useApp();

  // 更新稿严格要求：顶部双 Tab 顺序保持「我的冰箱 | 食材库」
  const [activeSubTab, setActiveSubTab] = useState<'fridge' | 'library'>('fridge');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'全部' | IngredientCategory>('全部');
  const [onlyExpiring, setOnlyExpiring] = useState(false);

  // 2-2 食材对应食谱弹窗
  const [recipeModalItem, setRecipeModalItem] = useState<{
    name: string;
    emoji?: string;
    category?: IngredientCategory;
    nutritionHint?: string;
  } | null>(null);

  // 2-6 更新稿铅笔编辑弹窗
  const [editingItem, setEditingItem] = useState<FridgeItem | null>(null);
  const [editDays, setEditDays] = useState(3);
  const [editQty, setEditQty] = useState('');

  // 2-7 食材录入面板
  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState('');
  const [addCategory, setAddCategory] = useState<IngredientCategory>('鲜蔬');
  const [addEmoji, setAddEmoji] = useState('🍅');
  const [addQuantity, setAddQuantity] = useState('2 个');
  const [addInputType, setAddInputType] = useState<'fresh' | 'seasoning'>('fresh');
  const [addRemainingDays, setAddRemainingDays] = useState(3);
  const [addProdDate, setAddProdDate] = useState('2026-10-15');
  const [addShelfLife, setAddShelfLife] = useState(180);
  const [simulatingMode, setSimulatingMode] = useState<'scan' | 'photo' | 'voice' | null>(null);
  const [simCounter, setSimCounter] = useState(0);

  const expiringItems = useMemo(
    () => fridgeItems.filter((item) => item.remainingDays <= 2),
    [fridgeItems]
  );

  const filteredFridgeItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...fridgeItems]
      .filter((item) => {
        if (onlyExpiring && item.remainingDays > 2) return false;
        if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
        if (q && !item.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.remainingDays - b.remainingDays);
  }, [fridgeItems, onlyExpiring, selectedCategory, searchQuery]);

  const filteredLibraryItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingredients.filter((item) => {
      if (selectedCategory !== '全部' && item.category !== selectedCategory) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.nutritionHint.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [ingredients, selectedCategory, searchQuery]);

  const openEditModal = (item: FridgeItem) => {
    setEditingItem(item);
    setEditDays(item.remainingDays);
    setEditQty(item.quantity);
  };

  const handleSaveEdit = () => {
    if (!editingItem) return;
    updateFridgeItem(editingItem.id, {
      remainingDays: Math.max(0, editDays),
      quantity: editQty.trim() || editingItem.quantity,
    });
    setEditingItem(null);
  };

  const openAddModal = () => {
    setAddName('');
    setAddCategory('鲜蔬');
    setAddEmoji('🥬');
    setAddQuantity('1 份');
    setAddInputType('fresh');
    setAddRemainingDays(3);
    setAddProdDate('2026-10-15');
    setAddShelfLife(180);
    setShowAddModal(true);
  };

  const handleSmartSimulate = (mode: 'scan' | 'photo' | 'voice') => {
    setSimulatingMode(mode);
    const pool = SMART_SIMULATION_PRESETS.filter((p) => p.mode === mode);
    const picked = pool[simCounter % pool.length];
    setSimCounter((c) => c + 1);

    window.setTimeout(() => {
      setSimulatingMode(null);
      setAddName(picked.name);
      setAddCategory(picked.category);
      setAddEmoji(picked.emoji);
      setAddQuantity(picked.quantity);
      setAddInputType(picked.inputType);
      setAddRemainingDays(picked.remainingDays);
      if (picked.productionDate) setAddProdDate(picked.productionDate);
      if (picked.shelfLifeDays) setAddShelfLife(picked.shelfLifeDays);
      showToast(picked.label, 'success');
    }, 600);
  };

  const computedSeasoningRemaining = useMemo(() => {
    if (!addProdDate) return addShelfLife;
    const prod = new Date(addProdDate);
    if (Number.isNaN(prod.getTime())) return addShelfLife;
    const now = new Date('2026-11-26');
    const passed = Math.max(0, Math.floor((now.getTime() - prod.getTime()) / (1000 * 3600 * 24)));
    return Math.max(1, addShelfLife - passed);
  }, [addProdDate, addShelfLife]);

  const handleConfirmAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = addName.trim();
    if (!cleanName) {
      showToast('请先输入或智能识别食材名称', 'warning');
      return;
    }
    const matchedCatalog = ingredients.find((i) => i.name === cleanName);
    const finalEmoji = matchedCatalog?.emoji ?? addEmoji ?? CATEGORY_EMOJI_MAP[addCategory];
    const finalDays = addInputType === 'seasoning' ? computedSeasoningRemaining : Math.max(1, addRemainingDays);

    addFridgeItem({
      ingredientId: matchedCatalog?.id,
      name: cleanName,
      category: addCategory,
      emoji: finalEmoji,
      quantity: addQuantity.trim() || '1 份',
      remainingDays: finalDays,
      inputType: addInputType,
      productionDate: addInputType === 'seasoning' ? addProdDate : undefined,
      shelfLifeDays: addInputType === 'seasoning' ? addShelfLife : undefined,
    });
    setShowAddModal(false);
  };

  const getExpiryMeta = (days: number) => {
    if (days <= 2) {
      return {
        bg: 'var(--danger-soft)',
        color: 'var(--danger)',
        border: 'var(--danger)',
        text: days <= 0 ? '今日到期' : `剩余 ${days} 天 · 优先消耗`,
      };
    }
    if (days <= 5) {
      return {
        bg: 'var(--accent-soft)',
        color: 'var(--brand-strong)',
        border: 'var(--border)',
        text: `剩余 ${days} 天`,
      };
    }
    return {
      bg: 'var(--success-soft)',
      color: 'var(--success)',
      border: 'var(--border)',
      text: `保鲜 ${days} 天`,
    };
  };

  const getRecipeCountForIngredient = (ingName: string, relatedIds: string[]) => {
    const idSet = new Set(relatedIds);
    return recipes.filter(
      (r) =>
        idSet.has(r.id) ||
        r.ingredients.some((i) => i.name.includes(ingName) || ingName.includes(i.name))
    ).length;
  };

  return (
    <div className="relative flex flex-col h-full overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶部栏：精细下划线双 Tab「我的冰箱 | 食材库」 */}
      <header
        className="shrink-0 pt-safe px-4 pb-3 border-b"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border)',
        }}
      >
        <div className="flex items-end justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
          <div>
            <div className="zf-eyebrow">PANTRY & INVENTORY</div>
            <div className="flex items-center gap-5 mt-1">
              <button
                type="button"
                onClick={() => setActiveSubTab('fridge')}
                className="relative pb-1.5 flex items-center gap-1.5 text-sm font-bold transition-colors cursor-pointer"
                style={{
                  color: activeSubTab === 'fridge' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span className="zf-display">我的冰箱</span>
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
                onClick={() => {
                  setActiveSubTab('library');
                  setOnlyExpiring(false);
                }}
                className="relative pb-1.5 flex items-center gap-1.5 text-sm font-bold transition-colors cursor-pointer"
                style={{
                  color: activeSubTab === 'library' ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span className="zf-display">食材库</span>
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
          </div>

          {activeSubTab === 'fridge' && (
            <button
              type="button"
              onClick={openAddModal}
              className="zf-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              录入食材
            </button>
          )}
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
                ? '检索冰箱库存，如：番茄、鸡胸肉…'
                : '检索食材图鉴与营养，如：西兰花、高蛋白…'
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

        {/* 分类筛选条 */}
        <div className="flex items-center gap-1.5 mt-2.5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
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

      {/* 主滚动区 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-24 space-y-3 no-scrollbar">
        {activeSubTab === 'fridge' ? (
          <>
            {/* 临期提醒横幅（细线左缘警示） */}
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
                  color: onlyExpiring ? '#FFFFFF' : 'var(--danger)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.9} />
                  <div className="min-w-0">
                    <div className="zf-num text-xs font-bold">
                      你有 {expiringItems.length} 样食材即将临期
                    </div>
                    <div className="text-[11px] opacity-90 truncate">
                      {expiringItems.map((i) => `${i.name}(剩${i.remainingDays}天)`).join(' · ')}
                    </div>
                  </div>
                </div>
                <span
                  className="shrink-0 text-[10px] font-semibold px-2 py-1"
                  style={{
                    backgroundColor: onlyExpiring ? '#FFFFFF' : 'var(--danger)',
                    color: onlyExpiring ? 'var(--danger)' : '#FFFFFF',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {onlyExpiring ? '显示全部' : '筛选临期'}
                </span>
              </button>
            )}

            {/* 冰箱食材列表 */}
            {filteredFridgeItems.length === 0 ? (
              <div className="zf-card p-6 text-center space-y-2">
                <Refrigerator className="w-7 h-7 mx-auto" style={{ color: 'var(--text-muted)' }} strokeWidth={1.5} />
                <div className="zf-display text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {onlyExpiring ? '当前分类暂无临期食材' : '此分类尚未存入食材'}
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  点击下方「录入新食材」，支持条码扫描、拍照识别或语音快速建档
                </p>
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
                      className="zf-card p-3 flex items-center gap-3 cursor-pointer"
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
                        <div className="flex items-center gap-2">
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
                        </div>
                        <div className="zf-num flex items-center flex-wrap gap-1.5 mt-1">
                          <span
                            className="text-[10px] font-semibold px-1.5 py-0.5"
                            style={{
                              backgroundColor: meta.bg,
                              color: meta.color,
                              borderRadius: 'var(--r-chip)',
                            }}
                          >
                            {meta.text}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            余量 {item.quantity}
                          </span>
                          {item.productionDate && (
                            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              产自 {item.productionDate}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 右侧操作：铅笔编辑按钮 + 放进菜篮子 */}
                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`编辑${item.name}`}
                          onClick={() => openEditModal(item)}
                          className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <Pencil className="w-3.5 h-3.5" strokeWidth={1.8} />
                        </button>
                        <button
                          type="button"
                          aria-label={`把${item.name}放进菜篮子`}
                          onClick={() => {
                            toggleBasketItem(item.name);
                            showToast(
                              inBasket ? `已移出菜篮子：${item.name}` : `已放进菜篮子：${item.name}`,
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

            {/* 底部录入新食材按钮 */}
            <button
              type="button"
              onClick={openAddModal}
              className="zf-btn-primary w-full py-3 px-4 flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>录入新食材（扫码 / 拍照 / 语音）</span>
            </button>
          </>
        ) : (
          /* Tab 2：食材库图鉴（2-1 & 2-2） */
          <>
            <div className="flex items-center justify-between pb-1 border-b" style={{ borderColor: 'var(--border)' }}>
              <span className="zf-eyebrow">CATALOG DIRECTORY</span>
              <span className="zf-num text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {filteredLibraryItems.length} 种食材
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {filteredLibraryItems.map((ing) => {
                const inBasket = basketNames.includes(ing.name);
                const inFridge = fridgeItems.some((f) => f.name === ing.name);
                const recipeCount = getRecipeCountForIngredient(ing.name, ing.relatedRecipeIds);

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
                    className="zf-card p-3 flex flex-col justify-between gap-2.5 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-1">
                        <div
                          className="w-10 h-10 flex items-center justify-center text-xl"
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
                            className="zf-num text-[10px] font-semibold px-1.5 py-0.5"
                            style={{
                              backgroundColor: 'var(--brand-soft)',
                              color: 'var(--brand-strong)',
                              borderRadius: 'var(--r-chip)',
                            }}
                          >
                            {recipeCount} 食谱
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
                              在库
                            </span>
                          )}
                        </div>
                      </div>

                      <h3 className="zf-display text-sm font-bold mt-2 truncate" style={{ color: 'var(--text-primary)' }}>
                        {ing.name}
                      </h3>
                      <p className="text-[11px] line-clamp-1 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {ing.nutritionHint}
                      </p>
                    </div>

                    <div
                      className="flex items-center justify-between gap-1.5 pt-2 border-t"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <span className="zf-num text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        存 {ing.defaultShelfDays} 天
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBasketItem(ing.name);
                          showToast(
                            inBasket ? `已移出菜篮子：${ing.name}` : `已加入菜篮子：${ing.name}`,
                            'success'
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                          inBasket ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {inBasket ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                        {inBasket ? '已选' : '加篮'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 悬浮菜篮子徽标条（左下角，与右侧 FloatingChef 建筑感徽标条成对呼应） */}
      <button
        type="button"
        onClick={() =>
          navigate({
            name: 'cooking-game',
            initialIngredientNames: basketNames,
          })
        }
        className="absolute left-3.5 bottom-3.5 z-20 flex items-center gap-2 px-3 py-2 transition-transform active:translate-y-[1px] cursor-pointer"
        style={{
          backgroundColor: 'var(--surface-contrast)',
          color: 'var(--surface-contrast-text)',
          border: 'var(--border-w) solid var(--ink-strong)',
          borderRadius: 'var(--r-btn)',
          boxShadow: 'var(--shadow-float)',
        }}
      >
        <ShoppingBasket className="w-4 h-4 shrink-0" strokeWidth={1.9} />
        <div className="flex flex-col items-start leading-tight">
          <span className="text-[11px] font-semibold tracking-[0.04em]">去搭配烹饪</span>
          <span className="text-[9px] opacity-75 max-w-[104px] truncate">
            {basketNames.length > 0 ? basketNames.slice(0, 3).join(' · ') : '自由实验厨房'}
          </span>
        </div>
        <span
          className="zf-num min-w-[20px] h-5 px-1.5 text-[10px] font-bold flex items-center justify-center"
          style={{
            backgroundColor: 'var(--brand)',
            color: '#FFFFFF',
            borderRadius: 'var(--r-chip)',
          }}
        >
          {basketNames.length}
        </span>
      </button>

      {/* 2-2 食材对应食谱弹窗 */}
      {recipeModalItem && (
        <IngredientRecipeModal
          ingredientName={recipeModalItem.name}
          emoji={recipeModalItem.emoji}
          category={recipeModalItem.category}
          nutritionHint={recipeModalItem.nutritionHint}
          onClose={() => setRecipeModalItem(null)}
        />
      )}

      {/* 2-6 更新稿：铅笔编辑弹窗 */}
      {editingItem && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
          onClick={() => setEditingItem(null)}
        >
          <div
            className="w-full p-4 pb-safe space-y-4 animate-zf-pop"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderTop: 'var(--border-w) solid var(--border-strong)',
              borderTopLeftRadius: 'var(--r-modal)',
              borderTopRightRadius: 'var(--r-modal)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2.5">
                <span className="text-xl">{editingItem.emoji}</span>
                <div>
                  <div className="zf-eyebrow">EDIT INVENTORY</div>
                  <h3 className="zf-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    编辑「{editingItem.name}」
                  </h3>
                </div>
              </div>
              <button
                type="button"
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
              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  剩余可存放天数（天）
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditDays((d) => Math.max(0, d - 1))}
                    className="zf-btn-secondary w-10 h-10 font-bold text-base cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={editDays}
                    onChange={(e) => setEditDays(Math.max(0, Number(e.target.value) || 0))}
                    className="zf-input zf-num flex-1 h-10 text-center text-base font-bold"
                    style={{ color: editDays <= 2 ? 'var(--danger)' : 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setEditDays((d) => d + 1)}
                    className="zf-btn-secondary w-10 h-10 font-bold text-base cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[1, 3, 7, 14].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setEditDays(preset)}
                      className={`zf-num py-1.5 text-[11px] font-semibold justify-center cursor-pointer ${
                        editDays === preset ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {preset} 天
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  当前数量 / 余量
                </label>
                <input
                  type="text"
                  value={editQty}
                  onChange={(e) => setEditQty(e.target.value)}
                  placeholder="例如：3 个、半瓶、200g"
                  className="zf-input w-full h-10 px-3 text-sm"
                />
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
                移除
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="zf-btn-primary flex-1 py-2.5 text-xs font-semibold cursor-pointer"
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-7 食材录入面板（扫码/拍照/语音仿真） */}
      {showAddModal && (
        <div
          className="absolute inset-0 z-50 flex items-end justify-center animate-zf-fade"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.5)' }}
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-h-[88%] flex flex-col overflow-hidden animate-zf-pop"
            style={{
              backgroundColor: 'var(--bg-page)',
              borderTop: 'var(--border-w) solid var(--border-strong)',
              borderTopLeftRadius: 'var(--r-modal)',
              borderTopRightRadius: 'var(--r-modal)',
              boxShadow: 'var(--shadow-float)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="shrink-0 px-4 py-3.5 border-b flex items-center justify-between"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">NEW STOCK ENTRY</div>
                <h3 className="zf-display text-base font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  录入新食材到冰箱
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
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

            <form onSubmit={handleConfirmAdd} className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 no-scrollbar">
              {/* 3 个智能识别快捷入口 */}
              <div>
                <div className="zf-eyebrow mb-2">SMART RECOGNITION · 点击自动识别</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { mode: 'scan' as const, label: '扫码录入', sub: '条码识别', Icon: ScanBarcode },
                    { mode: 'photo' as const, label: '拍照识食材', sub: '视觉识别', Icon: Camera },
                    { mode: 'voice' as const, label: '语音输入', sub: '语音转填', Icon: Mic },
                  ].map(({ mode, label, sub, Icon }) => {
                    const loading = simulatingMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        disabled={simulatingMode !== null}
                        onClick={() => handleSmartSimulate(mode)}
                        className="zf-card p-2.5 flex flex-col items-center gap-1 cursor-pointer"
                        style={
                          loading
                            ? { backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)' }
                            : undefined
                        }
                      >
                        <Icon
                          className={`w-4 h-4 ${loading ? 'animate-pulse' : ''}`}
                          style={{ color: 'var(--brand)' }}
                          strokeWidth={1.8}
                        />
                        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {loading ? '识别中…' : label}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 基本信息 */}
              <div className="zf-card p-3 space-y-2.5">
                <div>
                  <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--text-secondary)' }}>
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
                      {addEmoji}
                    </span>
                    <input
                      type="text"
                      value={addName}
                      onChange={(e) => setAddName(e.target.value)}
                      placeholder="输入食材名，如：番茄、土豆、牛腩…"
                      className="zf-input flex-1 h-10 px-3 text-sm"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 mt-2 overflow-x-auto no-scrollbar">
                    {ingredients.slice(0, 8).map((quick) => (
                      <button
                        key={quick.id}
                        type="button"
                        onClick={() => {
                          setAddName(quick.name);
                          setAddCategory(quick.category);
                          setAddEmoji(quick.emoji);
                          setAddQuantity(`1 ${quick.unit}`);
                          setAddRemainingDays(quick.defaultShelfDays);
                          setAddInputType(quick.category === '调料' ? 'seasoning' : 'fresh');
                        }}
                        className="zf-chip shrink-0 px-2 py-1 text-[11px] font-medium cursor-pointer"
                      >
                        {quick.emoji} {quick.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                    所属分类
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['鲜蔬', '肉蛋', '水产', '主食', '调料'] as IngredientCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          setAddCategory(cat);
                          setAddEmoji(CATEGORY_EMOJI_MAP[cat]);
                          if (cat === '调料') {
                            setAddInputType('seasoning');
                          } else {
                            setAddInputType('fresh');
                            setAddRemainingDays(cat === '鲜蔬' ? 3 : cat === '水产' ? 1 : 4);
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
                </div>

                <div>
                  <label className="text-xs font-semibold block mb-1" style={{ color: 'var(--text-secondary)' }}>
                    存入数量
                  </label>
                  <input
                    type="text"
                    value={addQuantity}
                    onChange={(e) => setAddQuantity(e.target.value)}
                    placeholder="如：3 个、500g、1 瓶"
                    className="zf-input w-full h-10 px-3 text-sm"
                  />
                </div>
              </div>

              {/* 保质期设定 */}
              <div className="zf-card p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                    保质期记录
                  </span>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setAddInputType('fresh')}
                      className={`px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                        addInputType === 'fresh' ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      生鲜天数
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
                      <span style={{ color: 'var(--text-secondary)' }}>可存放天数（蔬菜默认 3 天）</span>
                      <span className="zf-num font-bold" style={{ color: 'var(--brand-strong)' }}>
                        {addRemainingDays} 天
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      value={Math.min(30, addRemainingDays)}
                      onChange={(e) => setAddRemainingDays(Number(e.target.value))}
                      className="w-full accent-[var(--brand)]"
                    />
                    <div className="grid grid-cols-6 gap-1">
                      {[1, 2, 3, 5, 7, 14].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setAddRemainingDays(d)}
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
                      自动推算：当前预计剩余保质期约 <strong className="zf-num">{computedSeasoningRemaining} 天</strong>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="zf-btn-primary w-full py-3 text-xs font-semibold cursor-pointer mb-2"
              >
                确认存入我的冰箱
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IngredientsPage;
