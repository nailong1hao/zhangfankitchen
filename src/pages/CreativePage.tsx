import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  Coffee,
  Dessert,
  Heart,
  Lock,
  Plus,
  Search,
  Unlock,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CREATIVE_SUBCATEGORIES } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import type { CreativeCategory, CreativeItem, FoodArtKind } from '../types';

export interface CreativePageProps {
  initialCategory?: CreativeCategory;
}

const CATEGORY_META: Array<{
  id: CreativeCategory;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'drink', label: '创意饮品', icon: <Coffee size={13} /> },
  { id: 'dessert', label: '创意甜品', icon: <Dessert size={13} /> },
  { id: 'dish', label: '创意菜肴', icon: <UtensilsCrossed size={13} /> },
];

const ART_OPTIONS_BY_CAT: Record<CreativeCategory, Array<{ kind: FoodArtKind; name: string }>> = {
  drink: [
    { kind: 'osmanthus-latte', name: '桂花拿铁杯' },
    { kind: 'mango-pomelo-sago', name: '芒果鲜果杯' },
  ],
  dessert: [
    { kind: 'caramel-pudding', name: '焦糖布丁' },
    { kind: 'fermented-rice-balls', name: '桂花圆子盅' },
  ],
  dish: [
    { kind: 'fried-tomato-egg', name: '流心番茄炸蛋' },
    { kind: 'chicken-grain-bowl', name: '黑椒鸡胸碗' },
    { kind: 'avocado-toast', name: '牛油果轻食' },
    { kind: 'shrimp-salad', name: '鲜虾温沙拉' },
  ],
};

export const CreativePage: React.FC<CreativePageProps> = ({ initialCategory = 'drink' }) => {
  const { creatives, unlockCreative, addCreative, goBack, navigate, showToast } = useApp();

  const [category, setCategory] = useState<CreativeCategory>(initialCategory);
  const [subCategory, setSubCategory] = useState<string>('全部');
  const [searchText, setSearchText] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [showPublishModal, setShowPublishModal] = useState(false);

  const [pubCategory, setPubCategory] = useState<CreativeCategory>(initialCategory);
  const [pubSubCategory, setPubSubCategory] = useState<string>(CREATIVE_SUBCATEGORIES[initialCategory][0]);
  const [pubTitle, setPubTitle] = useState('');
  const [pubSummary, setPubSummary] = useState('');
  const [pubIngredientsText, setPubIngredientsText] = useState('');
  const [pubStepsText, setPubStepsText] = useState('');
  const [pubIsPaid, setPubIsPaid] = useState(false);
  const [pubPriceInput, setPubPriceInput] = useState<string>('');
  const [pubArt, setPubArt] = useState<FoodArtKind>(ART_OPTIONS_BY_CAT[initialCategory][0].kind);

  const currentSubCategories = CREATIVE_SUBCATEGORIES[category];
  const currentCatMeta = CATEGORY_META.find((c) => c.id === category) ?? CATEGORY_META[0];

  const handleChangeCategory = (nextCat: CreativeCategory) => {
    setCategory(nextCat);
    setSubCategory('全部');
  };

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return creatives.filter((item) => {
      if (item.category !== category) return false;
      if (subCategory !== '全部' && item.subCategory !== subCategory) return false;
      if (priceFilter === 'free' && item.isPaid) return false;
      if (priceFilter === 'paid' && !item.isPaid) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        (item.subCategory?.toLowerCase().includes(q) ?? false) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.ingredients.some((i) => i.toLowerCase().includes(q))
      );
    });
  }, [category, subCategory, creatives, priceFilter, searchText]);

  const activeItem: CreativeItem | null = useMemo(
    () => (activeItemId ? creatives.find((c) => c.id === activeItemId) ?? null : null),
    [activeItemId, creatives]
  );

  const openPublishModal = () => {
    setPubCategory(category);
    setPubSubCategory(
      subCategory !== '全部' ? subCategory : CREATIVE_SUBCATEGORIES[category][0]
    );
    setPubArt(ART_OPTIONS_BY_CAT[category][0].kind);
    setPubPriceInput('');
    setShowPublishModal(true);
  };

  const handleToggleLike = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = pubTitle.trim();
    if (!cleanTitle) {
      showToast('请输入自创作品名称', 'warning');
      return;
    }
    const ingredients = pubIngredientsText
      .split(/[\n,，、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const steps = pubStepsText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (ingredients.length === 0 || steps.length === 0) {
      showToast('请至少填写所需食材与 1 条制作步骤', 'warning');
      return;
    }

    let parsedPrice: number | undefined;
    if (pubIsPaid) {
      const val = Number(pubPriceInput.trim());
      if (!pubPriceInput.trim() || Number.isNaN(val) || val < 0.1 || val > 999) {
        showToast('请输入合法的自定义价格（0.1 ~ 999 元）', 'warning');
        return;
      }
      parsedPrice = Number(val.toFixed(2));
    }

    addCreative({
      category: pubCategory,
      subCategory: pubSubCategory,
      title: cleanTitle,
      summary: pubSummary.trim() || '我的独家厨房灵感，简洁易做风味出众。',
      ingredients,
      steps,
      art: pubArt,
      isPaid: pubIsPaid,
      price: parsedPrice,
      tags: [pubSubCategory, pubIsPaid ? '原创私房' : '免费分享'],
    });

    setCategory(pubCategory);
    setSubCategory(pubSubCategory);
    setPubTitle('');
    setPubSummary('');
    setPubIngredientsText('');
    setPubStepsText('');
    setPubIsPaid(false);
    setPubPriceInput('');
    setShowPublishModal(false);
  };

  return (
    <div
      className="flex flex-col h-full w-full overflow-hidden"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      {/* 顶栏 */}
      <header
        className="pt-safe px-4 pb-3 shrink-0 border-b flex items-center justify-between gap-2"
        style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={goBack}
            className="zf-btn-secondary w-9 h-9 flex items-center justify-center cursor-pointer"
            aria-label="返回"
          >
            <ChevronLeft size={18} />
          </button>
          <div>
            <h1 className="zf-display text-[17px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              {currentCatMeta.label}
            </h1>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              细分品类探索 · 支持免费与自定义定价私房配方
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openPublishModal}
          className="zf-btn-primary px-3 py-1.5 text-[12px] flex items-center gap-1 cursor-pointer"
        >
          <Plus size={14} strokeWidth={2.5} />
          发表自创
        </button>
      </header>

      {/* 细分品类主导航 + 轻量大类切换 + 搜索与价格筛选 */}
      <div className="px-4 pt-3 pb-2 shrink-0 space-y-2.5">
        {/* 当前大类下的 5 个细分品类 */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {['全部', ...currentSubCategories].map((sub) => {
            const active = subCategory === sub;
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSubCategory(sub)}
                className={`px-3 py-1.5 text-[11.5px] font-semibold shrink-0 cursor-pointer ${
                  active ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                {sub}
              </button>
            );
          })}
        </div>

        {/* 轻量大类快速切换（方便跨频道浏览） */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {CATEGORY_META.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleChangeCategory(cat.id)}
                  className="px-2 py-1 text-[10.5px] font-semibold inline-flex items-center gap-1 border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                    borderColor: active ? 'var(--brand)' : 'var(--border)',
                    color: active ? 'var(--brand-strong)' : 'var(--text-muted)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {cat.icon}
                  <span>{cat.label.replace('创意', '')}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: 'all' as const, label: '全部' },
              { id: 'free' as const, label: '免费' },
              { id: 'paid' as const, label: '收费' },
            ].map((pf) => {
              const active = priceFilter === pf.id;
              return (
                <button
                  key={pf.id}
                  type="button"
                  onClick={() => setPriceFilter(pf.id)}
                  className={`px-2 py-1 text-[10.5px] font-semibold cursor-pointer ${
                    active ? 'zf-chip-active' : 'zf-chip'
                  }`}
                >
                  {pf.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="zf-input flex items-center gap-2 px-3 py-2">
          <Search size={14} style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={`在${currentCatMeta.label}中搜索菜名、食材或作者...`}
            className="flex-1 text-[12px] bg-transparent outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          {searchText && (
            <button
              type="button"
              onClick={() => setSearchText('')}
              style={{ color: 'var(--text-muted)' }}
              className="cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      {/* 创意作品列表 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-2 pb-20 space-y-3">
        {filteredItems.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-2">
            <div className="zf-eyebrow">EMPTY ARCHIVE</div>
            <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
              暂未找到相关创意配方
            </div>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              更换关键词或点击「发表自创」提交你的原创作品。
            </p>
          </div>
        ) : (
          filteredItems.map((item) => {
            const isLocked = item.isPaid && !item.unlocked;
            const liked = likedIds.includes(item.id);
            return (
              <article
                key={item.id}
                onClick={() => setActiveItemId(item.id)}
                className="zf-card p-3 flex gap-3 cursor-pointer active:opacity-90 transition-opacity animate-zf-pop"
              >
                <div className="relative w-24 h-24 shrink-0">
                  <FoodArt kind={item.art} className="w-full h-full" rounded="rounded-[var(--r-media)]" />
                  <span
                    className="absolute top-1.5 left-1.5 px-1.5 py-0.5 text-[9.5px] font-bold flex items-center gap-0.5 zf-num"
                    style={
                      !item.isPaid
                        ? {
                            backgroundColor: 'var(--success)',
                            color: 'var(--text-on-brand, #FFFFFF)',
                            borderRadius: 'var(--r-chip)',
                          }
                        : item.unlocked
                          ? {
                              backgroundColor: 'var(--bg-card)',
                              color: 'var(--brand-strong)',
                              border: '1px solid var(--border)',
                              borderRadius: 'var(--r-chip)',
                            }
                          : {
                              backgroundColor: 'var(--surface-contrast)',
                              color: 'var(--surface-contrast-text)',
                              borderRadius: 'var(--r-chip)',
                            }
                    }
                  >
                    {!item.isPaid ? (
                      '免费公开'
                    ) : item.unlocked ? (
                      <>
                        <Unlock size={9} /> 已解锁
                      </>
                    ) : (
                      <>
                        <Lock size={9} /> ¥{item.price?.toFixed(1)}
                      </>
                    )}
                  </span>
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <h2 className="text-[14.5px] font-bold line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                      {item.title}
                    </h2>
                    <p className="text-[11px] mt-1 line-clamp-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-2 space-y-1.5">
                    <div className="flex flex-wrap gap-1">
                      {item.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className="zf-chip px-1.5 py-0.5 text-[9.5px]">
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div
                      className="flex items-center justify-between text-[11px] pt-1 border-t"
                      style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                    >
                      <span className="truncate font-medium" style={{ color: 'var(--text-secondary)' }}>
                        {item.author}
                      </span>
                      <div className="flex items-center gap-2.5 shrink-0 zf-num">
                        <span className="flex items-center gap-0.5">
                          <Users size={11} /> {item.learners}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleToggleLike(item.id, e)}
                          className="flex items-center gap-0.5 cursor-pointer"
                          style={{ color: liked ? 'var(--danger)' : 'var(--text-muted)' }}
                        >
                          <Heart size={11} fill={liked ? 'currentColor' : 'none'} />
                          {item.likes + (liked ? 1 : 0)}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="self-center shrink-0">
                  <span
                    className={`px-2.5 py-1.5 text-[11px] font-bold block ${
                      isLocked ? 'zf-btn-primary' : 'zf-btn-secondary'
                    }`}
                  >
                    {isLocked ? '解锁' : '学习'}
                  </span>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* 创意详情学习 / 模拟解锁抽屉 */}
      {activeItem && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 animate-zf-fade"
          onClick={() => setActiveItemId(null)}
        >
          <div
            className="zf-modal w-full max-w-[400px] max-h-[85vh] flex flex-col overflow-hidden animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative shrink-0 border-b" style={{ borderColor: 'var(--border)' }}>
              <FoodArt kind={activeItem.art} className="w-full h-36" rounded="rounded-none" showSteam />
              <button
                type="button"
                onClick={() => setActiveItemId(null)}
                className="zf-btn-secondary absolute top-3 right-3 w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
              <span
                className="absolute bottom-3 left-4 px-2 py-0.5 text-[10.5px] font-bold zf-num"
                style={{
                  backgroundColor: !activeItem.isPaid
                    ? 'var(--success)'
                    : activeItem.unlocked
                      ? 'var(--brand)'
                      : 'var(--surface-contrast)',
                  color:
                    !activeItem.isPaid || activeItem.unlocked
                      ? 'var(--text-on-brand, #FFFFFF)'
                      : 'var(--surface-contrast-text)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {!activeItem.isPaid
                  ? '免费公开配方'
                  : activeItem.unlocked
                    ? '已解锁私房配方'
                    : `收费学习 · ¥${activeItem.price?.toFixed(1)}`}
              </span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5 space-y-4">
              <div>
                <h2 className="zf-display text-[19px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeItem.title}
                </h2>
                <div className="text-[11.5px] mt-1 flex items-center gap-2 zf-num" style={{ color: 'var(--text-muted)' }}>
                  <span>作者：{activeItem.author}</span>
                  <span>·</span>
                  <span>{activeItem.learners} 人已学</span>
                </div>
                <p className="text-[12.5px] mt-2 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {activeItem.summary}
                </p>
              </div>

              {activeItem.isPaid && !activeItem.unlocked ? (
                <div className="zf-surface p-4 text-center space-y-3">
                  <div
                    className="w-11 h-11 mx-auto flex items-center justify-center border"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--brand)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <Lock size={20} />
                  </div>
                  <div>
                    <div className="text-[14.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      解锁作者私房精准配方
                    </div>
                    <p className="text-[12px] mt-1 zf-num" style={{ color: 'var(--text-secondary)' }}>
                      含 {activeItem.ingredients.length} 项精准配比食材与 {activeItem.steps.length} 步独家手法（原型提供免费模拟解锁）
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => unlockCreative(activeItem.id)}
                    className="zf-btn-primary w-full h-11 text-[13.5px] flex items-center justify-center gap-1.5 zf-num cursor-pointer"
                  >
                    模拟支付 ¥{activeItem.price?.toFixed(1)} 立即解锁
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="zf-surface p-3.5">
                    <div className="zf-eyebrow mb-2">INGREDIENTS · 准备食材</div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeItem.ingredients.map((ing, i) => (
                        <span key={i} className="zf-chip px-2 py-1 text-[11.5px] font-medium">
                          {ing}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="zf-eyebrow">METHOD · 制作步骤</div>
                    {activeItem.steps.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-3 p-3 border"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        <span className="zf-num text-[12px] font-bold shrink-0 mt-0.5" style={{ color: 'var(--brand)' }}>
                          0{idx + 1}
                        </span>
                        <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                          {st}
                        </p>
                      </div>
                    ))}
                  </div>

                  {activeItem.recipeId && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = activeItem.recipeId!;
                        setActiveItemId(null);
                        navigate({ name: 'recipe-learn', recipeId: targetId });
                      }}
                      className="zf-btn-primary w-full h-11 text-[13.5px] flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen size={15} />
                      进入沉浸式分步语音学习页
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 发表自创表单抽屉 */}
      {showPublishModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 animate-zf-fade"
          onClick={() => setShowPublishModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[400px] max-h-[88vh] flex flex-col overflow-hidden animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">PUBLISH RECIPE</div>
                <h2 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  发表我的自创配方
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={handlePublishSubmit}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5 space-y-3.5"
            >
              <div>
                <label className="block text-[12px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  作品大类
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {CATEGORY_META.map((c) => {
                    const active = pubCategory === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setPubCategory(c.id);
                          setPubSubCategory(CREATIVE_SUBCATEGORIES[c.id][0]);
                          setPubArt(ART_OPTIONS_BY_CAT[c.id][0].kind);
                        }}
                        className={`py-2 text-[12px] font-bold justify-center cursor-pointer ${
                          active ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  细分品类
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CREATIVE_SUBCATEGORIES[pubCategory].map((sub) => {
                    const active = pubSubCategory === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setPubSubCategory(sub)}
                        className={`px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer ${
                          active ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  作品名称 *
                </label>
                <input
                  type="text"
                  value={pubTitle}
                  onChange={(e) => setPubTitle(e.target.value)}
                  placeholder="例如：海盐焦糖冰摇生椰拿铁"
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  灵感亮点
                </label>
                <input
                  type="text"
                  value={pubSummary}
                  onChange={(e) => setPubSummary(e.target.value)}
                  placeholder="一句话描述这道创意作品的风味特点"
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  配图静物
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {ART_OPTIONS_BY_CAT[pubCategory].map((opt) => {
                    const active = pubArt === opt.kind;
                    return (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => setPubArt(opt.kind)}
                        className="flex items-center gap-2 p-2 border cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                          borderColor: active ? 'var(--brand)' : 'var(--border)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        <FoodArt kind={opt.kind} className="w-10 h-10 shrink-0" rounded="rounded-[var(--r-chip)]" />
                        <span
                          className="text-[12px] font-semibold"
                          style={{ color: active ? 'var(--brand-strong)' : 'var(--text-primary)' }}
                        >
                          {opt.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  所需食材 *（逗号或换行分隔）
                </label>
                <textarea
                  value={pubIngredientsText}
                  onChange={(e) => setPubIngredientsText(e.target.value)}
                  rows={2}
                  placeholder="例如：浓缩咖啡 1 颗，厚椰乳 180ml，海盐焦糖酱 1 勺"
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  制作步骤 *（每行一步）
                </label>
                <textarea
                  value={pubStepsText}
                  onChange={(e) => setPubStepsText(e.target.value)}
                  rows={3}
                  placeholder={'杯底抹一圈焦糖酱\n加入冰块和厚椰乳\n倒入浓缩咖啡液轻轻搅匀'}
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              {/* 免费公开 vs 收费学习 */}
              <div className="zf-surface p-3.5 space-y-2.5">
                <div className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  学习开放方式
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPubIsPaid(false)}
                    className="py-2 text-[12px] font-bold flex items-center justify-center gap-1 border cursor-pointer"
                    style={{
                      backgroundColor: !pubIsPaid ? 'var(--bg-card)' : 'transparent',
                      borderColor: !pubIsPaid ? 'var(--success)' : 'var(--border)',
                      color: !pubIsPaid ? 'var(--success)' : 'var(--text-secondary)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    {!pubIsPaid && <Check size={13} />} 免费公开
                  </button>
                  <button
                    type="button"
                    onClick={() => setPubIsPaid(true)}
                    className="py-2 text-[12px] font-bold flex items-center justify-center gap-1 border cursor-pointer"
                    style={{
                      backgroundColor: pubIsPaid ? 'var(--bg-card)' : 'transparent',
                      borderColor: pubIsPaid ? 'var(--brand)' : 'var(--border)',
                      color: pubIsPaid ? 'var(--brand-strong)' : 'var(--text-secondary)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    {pubIsPaid && <Check size={13} />} 收费学习
                  </button>
                </div>

                {pubIsPaid && (
                  <div className="pt-1 space-y-1.5">
                    <label className="block text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      自定义学习价格（元）*
                    </label>
                    <div className="zf-input flex items-center gap-1.5 px-3 py-2">
                      <span className="text-[14px] font-bold zf-num" style={{ color: 'var(--brand-strong)' }}>
                        ¥
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        min="0.1"
                        max="999"
                        value={pubPriceInput}
                        onChange={(e) => setPubPriceInput(e.target.value)}
                        placeholder="请输入自定义金额，例如 5.8"
                        className="flex-1 text-[13px] bg-transparent outline-none zf-num"
                        style={{ color: 'var(--text-primary)' }}
                      />
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        0.1 ~ 999 元
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="zf-btn-primary w-full h-11 text-[14px] cursor-pointer"
              >
                发布到创意厨房
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CreativePage;
