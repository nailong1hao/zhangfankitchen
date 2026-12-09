import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChefHat,
  ChevronLeft,
  Heart,
  ImagePlus,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Send,
  Star,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import { readAndCompressImage } from '../utils/imageUpload';
import type { SeasonalDish, SeasonType } from '../types';

const CITY_OPTIONS = ['北京', '上海', '杭州', '成都', '广州'];

const SEASON_OPTIONS: Array<{ key: SeasonType; label: string; title: string; subtitle: string }> = [
  { key: '春', label: '春季', title: '春日尝鲜', subtitle: '青蔬鲜嫩、春鱼肥美，清清爽爽一口春意' },
  { key: '夏', label: '夏季', title: '夏日解暑', subtitle: '轻食果饮与免开火凉拌，酷暑也能清爽开胃' },
  { key: '秋', label: '秋季', title: '秋日贴膘', subtitle: '板栗南瓜配桂花甜汤，温润滋补正当时' },
  { key: '冬', label: '冬季', title: '冬日暖锅', subtitle: '热气腾腾的砂锅炖菜与暖心甜品，驱寒治愈' },
];

function getDefaultSeason(): SeasonType {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return '春';
  if (m >= 6 && m <= 8) return '夏';
  if (m >= 9 && m <= 11) return '秋';
  return '冬';
}

export const SeasonalEatPage: React.FC = () => {
  const {
    profile,
    updateProfile,
    recipes,
    seasonalDishes,
    addSeasonalDish,
    addSeasonalDishComment,
    restaurants,
    addRestaurant,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [selectedSeason, setSelectedSeason] = useState<SeasonType>(getDefaultSeason);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'official' | 'user'>('all');
  const [selectedDishForSpots, setSelectedDishForSpots] = useState<SeasonalDish | null>(null);
  const [likedDishIds, setLikedDishIds] = useState<string[]>([]);
  const [openCommentDishIds, setOpenCommentDishIds] = useState<string[]>(['sd-1']);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});

  // 推荐时令菜表单弹窗
  const [showAddDishModal, setShowAddDishModal] = useState(false);
  const [dishName, setDishName] = useState('');
  const [dishSeason, setDishSeason] = useState<SeasonType>(getDefaultSeason);
  const [dishDesc, setDishDesc] = useState('');
  const [dishRecipeId, setDishRecipeId] = useState('');
  const [dishTagsInput, setDishTagsInput] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishUploading, setDishUploading] = useState(false);
  const dishFileRef = useRef<HTMLInputElement | null>(null);

  // 推荐店铺表单弹窗
  const [showAddSpotModal, setShowAddSpotModal] = useState(false);
  const [spotName, setSpotName] = useState('');
  const [spotAddress, setSpotAddress] = useState('');
  const [spotDistance, setSpotDistance] = useState('800m');
  const [spotPrice, setSpotPrice] = useState('55');
  const [spotHighlight, setSpotHighlight] = useState('');

  const activeSeasonMeta = useMemo(
    () => SEASON_OPTIONS.find((s) => s.key === selectedSeason) ?? SEASON_OPTIONS[2],
    [selectedSeason]
  );

  const filteredDishes = useMemo(() => {
    return seasonalDishes.filter((d) => {
      const dishSeasonKey = d.seasonKey ?? '秋';
      if (dishSeasonKey !== selectedSeason) return false;
      if (sourceFilter === 'official') return d.isOfficial;
      if (sourceFilter === 'user') return !d.isOfficial;
      return true;
    });
  }, [seasonalDishes, selectedSeason, sourceFilter]);

  const dishRestaurants = useMemo(() => {
    if (!selectedDishForSpots) return [];
    return restaurants.filter((r) => r.dishId === selectedDishForSpots.id);
  }, [restaurants, selectedDishForSpots]);

  const toggleLikeDish = (id: string) => {
    setLikedDishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCommentPanel = (id: string) => {
    setOpenCommentDishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmitDishComment = (dishId: string) => {
    const text = (commentInputs[dishId] ?? '').trim();
    if (!text) {
      showToast('写一句对这道菜的评价吧', 'warning');
      return;
    }
    addSeasonalDishComment(dishId, text);
    setCommentInputs((prev) => ({ ...prev, [dishId]: '' }));
    if (!openCommentDishIds.includes(dishId)) {
      setOpenCommentDishIds((prev) => [...prev, dishId]);
    }
  };

  const handlePickDishPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDishUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 840, 0.78);
      setDishImageUrl(dataUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '图片读取失败，请重试', 'warning');
    } finally {
      setDishUploading(false);
    }
  };

  const handleAddDishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = dishName.trim();
    if (!cleanName) {
      showToast('请填写推荐菜品名称', 'warning');
      return;
    }
    const matchedRecipe = recipes.find((r) => r.id === dishRecipeId);
    const seasonMeta = SEASON_OPTIONS.find((s) => s.key === dishSeason) ?? SEASON_OPTIONS[2];
    const customTags = dishTagsInput
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);

    addSeasonalDish({
      city: profile.city,
      season: seasonMeta.title,
      seasonKey: dishSeason,
      name: cleanName,
      description: dishDesc.trim() || '本地吃货亲测好吃的应季佳肴，推荐大家试试！',
      art: matchedRecipe?.art ?? 'chestnut-chicken',
      imageUrl: dishImageUrl || undefined,
      recipeId: matchedRecipe?.id,
      tags: customTags.length > 0 ? ['用户力荐', ...customTags.slice(0, 2)] : ['用户力荐', seasonMeta.title],
    });

    setSelectedSeason(dishSeason);
    setSourceFilter('all');
    setDishName('');
    setDishDesc('');
    setDishRecipeId('');
    setDishTagsInput('');
    setDishImageUrl('');
    setShowAddDishModal(false);
  };

  const handleNavigateSpot = (name: string, distance: string) => {
    showToast(`正在模拟地图导航前往「${name}」（距你 ${distance}）`, 'info');
  };

  const handleAddSpotSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDishForSpots) return;
    if (!spotName.trim()) {
      showToast('请填写推荐店铺的名称', 'warning');
      return;
    }
    addRestaurant({
      dishId: selectedDishForSpots.id,
      name: spotName.trim(),
      address: spotAddress.trim() || `${profile.city}市中心美食街 18 号`,
      distance: spotDistance.trim() || '850m',
      rating: 4.9,
      pricePerPerson: Math.max(10, Number(spotPrice) || 50),
      highlight: spotHighlight.trim() || '本地吃货私藏宝藏店，味道地道不踩雷。',
      recommendedBy: profile.nickname,
    });
    setSpotName('');
    setSpotAddress('');
    setSpotDistance('800m');
    setSpotPrice('55');
    setSpotHighlight('');
    setShowAddSpotModal(false);
  };

  const handleBackPress = () => {
    if (selectedDishForSpots) {
      setSelectedDishForSpots(null);
    } else {
      goBack();
    }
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
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={handleBackPress}
            className="zf-btn-secondary w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="返回"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0">
            <h1 className="zf-display text-[17px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {selectedDishForSpots
                ? `去哪吃 · ${selectedDishForSpots.name}`
                : `${profile.city}${activeSeasonMeta.label}吃点啥`}
            </h1>
            <p className="text-[11px] truncate zf-num" style={{ color: 'var(--text-muted)' }}>
              {selectedDishForSpots
                ? `共收录 ${dishRestaurants.length} 家同城口碑好店`
                : '自主切换四季风味 · 看风评、荐好菜、找好店'}
            </p>
          </div>
        </div>

        {selectedDishForSpots ? (
          <button
            type="button"
            onClick={() => setShowAddSpotModal(true)}
            className="zf-btn-primary px-3 py-1.5 text-[11.5px] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <Plus size={13} strokeWidth={2.5} />
            推荐店铺
          </button>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="zf-chip px-2 py-1">
              <MapPin size={12} style={{ color: 'var(--brand)' }} />
              <select
                value={profile.city}
                onChange={(e) => {
                  updateProfile({ city: e.target.value });
                  showToast(`已切换时令城市为「${e.target.value}」`, 'success');
                }}
                className="text-[11.5px] font-bold bg-transparent outline-none cursor-pointer"
                style={{ color: 'var(--brand-strong)' }}
                aria-label="选择城市"
              >
                {CITY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                setDishSeason(selectedSeason);
                setShowAddDishModal(true);
              }}
              className="zf-btn-primary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} strokeWidth={2.5} />
              推荐美食
            </button>
          </div>
        )}
      </header>

      {/* 子视图 A：时令菜品列表 */}
      {!selectedDishForSpots ? (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-20 space-y-4">
          {/* 四季自主选择导语头卡 */}
          <section className="zf-card p-4 space-y-3">
            <div>
              <div className="zf-eyebrow" style={{ color: 'var(--brand-strong)' }}>
                SEASONAL ARCHIVE · {profile.city} · {activeSeasonMeta.label}
              </div>
              <h2 className="zf-display text-[18px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                {activeSeasonMeta.title}，把当季风味搬上餐桌
              </h2>
              <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {activeSeasonMeta.subtitle}
              </p>
            </div>

            {/* 自主选择四季时令 */}
            <div className="pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
              <div className="grid grid-cols-4 gap-1.5">
                {SEASON_OPTIONS.map((s) => {
                  const active = selectedSeason === s.key;
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSelectedSeason(s.key)}
                      className={`py-1.5 text-[12px] font-bold cursor-pointer ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>

              {/* 来源细分（官方 vs 用户） */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {[
                    { id: 'all' as const, label: '综合' },
                    { id: 'official' as const, label: '官方推荐' },
                    { id: 'user' as const, label: '用户力荐' },
                  ].map((tab) => {
                    const active = sourceFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSourceFilter(tab.id)}
                        className="px-2.5 py-0.5 text-[10.5px] font-semibold border cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                          borderColor: active ? 'var(--brand)' : 'var(--border)',
                          color: active ? 'var(--brand-strong)' : 'var(--text-muted)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[10.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  共 {filteredDishes.length} 道
                </span>
              </div>
            </div>
          </section>

          {/* 时令菜品画报卡 */}
          {filteredDishes.length === 0 ? (
            <div className="zf-card p-7 text-center space-y-2.5">
              <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {activeSeasonMeta.label}暂无符合筛选的菜品
              </div>
              <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                点击右上角「推荐美食」，分享你在这个季节最爱吃的一道菜吧！
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {filteredDishes.map((dish) => {
                const spotCount = restaurants.filter((r) => r.dishId === dish.id).length;
                const liked = likedDishIds.includes(dish.id);
                const comments = dish.comments ?? [];
                const commentsOpen = openCommentDishIds.includes(dish.id);

                return (
                  <article key={dish.id} className="zf-card overflow-hidden animate-zf-pop">
                    <div className="relative border-b" style={{ borderColor: 'var(--border)' }}>
                      {dish.imageUrl ? (
                        <img
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="w-full h-40 object-cover block"
                        />
                      ) : (
                        <FoodArt kind={dish.art} className="w-full h-36" rounded="rounded-none" showSteam />
                      )}
                      <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
                        <span
                          className="px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: dish.isOfficial ? 'var(--brand)' : 'var(--surface-contrast)',
                            color: dish.isOfficial ? 'var(--text-on-brand, #FFFFFF)' : 'var(--surface-contrast-text)',
                            borderRadius: 'var(--r-chip)',
                          }}
                        >
                          {dish.isOfficial ? '官方推荐' : `用户力荐 · ${dish.author}`}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleLikeDish(dish.id)}
                        className="absolute top-2.5 right-3 px-2 py-1 text-[11px] font-bold flex items-center gap-1 border zf-num cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: liked ? 'var(--danger)' : 'var(--border)',
                          color: liked ? 'var(--danger)' : 'var(--text-secondary)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        <Heart size={11} fill={liked ? 'currentColor' : 'none'} />
                        {dish.likes + (liked ? 1 : 0)}
                      </button>
                    </div>

                    <div className="p-4 space-y-3">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="zf-display text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>
                            {dish.name}
                          </h3>
                          <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                            {profile.city} · {dish.season}
                          </span>
                        </div>
                        <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {dish.description}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {dish.tags.map((tag) => (
                            <span key={tag} className="zf-chip px-2 py-0.5 text-[10px]">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* 双入口按钮 + 风评展开入口 */}
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                        <button
                          type="button"
                          onClick={() => {
                            if (dish.recipeId) {
                              navigate({ name: 'recipe-learn', recipeId: dish.recipeId });
                            } else {
                              navigate({ name: 'assistant', initialPrompt: `教我做「${dish.name}」的家庭简易做法` });
                            }
                          }}
                          className="zf-btn-primary h-9 text-[12px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ChefHat size={13} />
                          自己做
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedDishForSpots(dish)}
                          className="zf-btn-secondary h-9 text-[12px] font-bold flex items-center justify-center gap-1 zf-num cursor-pointer"
                          style={{ borderColor: 'var(--brand)', color: 'var(--brand-strong)' }}
                        >
                          <Store size={13} />
                          去哪吃({spotCount})
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleCommentPanel(dish.id)}
                          className="zf-btn-secondary h-9 text-[12px] font-semibold flex items-center justify-center gap-1 zf-num cursor-pointer"
                          style={
                            commentsOpen
                              ? { borderColor: 'var(--brand)', backgroundColor: 'var(--brand-soft)', color: 'var(--brand-strong)' }
                              : undefined
                          }
                        >
                          <MessageCircle size={13} />
                          风评({comments.length})
                        </button>
                      </div>

                      {/* 菜品评论区（查看大家风评 + 发表评论） */}
                      {commentsOpen && (
                        <div
                          className="p-3 border space-y-2.5 animate-zf-fade"
                          style={{
                            backgroundColor: 'var(--bg-soft)',
                            borderColor: 'var(--border)',
                            borderRadius: 'var(--r-btn)',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                              食客风评区
                            </span>
                            <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                              {comments.length} 条真实评价
                            </span>
                          </div>

                          {comments.length === 0 ? (
                            <p className="text-[11.5px] py-1" style={{ color: 'var(--text-muted)' }}>
                              还没有评价，吃过这道菜的话来说说真实口感吧～
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {comments.map((c) => (
                                <div
                                  key={c.id}
                                  className="px-2.5 py-2 border text-[11.5px]"
                                  style={{
                                    backgroundColor: 'var(--bg-card)',
                                    borderColor: 'var(--border)',
                                    borderRadius: 'var(--r-chip)',
                                  }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                      {c.avatar} {c.author}
                                    </span>
                                    <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                                      {c.createdAt}
                                    </span>
                                  </div>
                                  <p className="leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                    {c.content}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center gap-1.5 pt-1">
                            <input
                              type="text"
                              value={commentInputs[dish.id] ?? ''}
                              onChange={(e) =>
                                setCommentInputs((prev) => ({ ...prev, [dish.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSubmitDishComment(dish.id);
                                }
                              }}
                              placeholder="写下你的真实口味评价…"
                              className="zf-input flex-1 px-2.5 py-1.5 text-[12px]"
                            />
                            <button
                              type="button"
                              onClick={() => handleSubmitDishComment(dish.id)}
                              className="zf-btn-primary px-2.5 py-1.5 text-[11.5px] flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Send size={11} />
                              发送
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* 子视图 B：附近餐厅列表 · 去哪吃 */
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-20 space-y-3.5 animate-zf-pop">
          {/* 当前菜品横卡 */}
          <div className="zf-card p-3 flex items-center gap-3">
            {selectedDishForSpots.imageUrl ? (
              <img
                src={selectedDishForSpots.imageUrl}
                alt={selectedDishForSpots.name}
                className="w-16 h-16 shrink-0 object-cover border"
                style={{ borderColor: 'var(--border)', borderRadius: 'var(--r-media)' }}
              />
            ) : (
              <FoodArt
                kind={selectedDishForSpots.art}
                className="w-16 h-16 shrink-0"
                rounded="rounded-[var(--r-media)]"
              />
            )}
            <div className="flex-1 min-w-0">
              <div className="zf-display text-[16px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {selectedDishForSpots.name}
              </div>
              <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                {selectedDishForSpots.description}
              </p>
              <button
                type="button"
                onClick={() => {
                  if (selectedDishForSpots.recipeId) {
                    navigate({ name: 'recipe-learn', recipeId: selectedDishForSpots.recipeId });
                  } else {
                    navigate({
                      name: 'assistant',
                      initialPrompt: `教我做「${selectedDishForSpots.name}」的家庭简易做法`,
                    });
                  }
                }}
                className="text-[11px] font-semibold mt-1 inline-flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--brand-strong)' }}
              >
                <ChefHat size={12} /> 想自己下厨？查看对应食谱 →
              </button>
            </div>
          </div>

          {/* 附近推荐餐厅列表 */}
          <div className="space-y-3">
            {dishRestaurants.length === 0 ? (
              <div className="zf-card p-6 text-center space-y-2">
                <Store size={24} strokeWidth={1.5} className="mx-auto" style={{ color: 'var(--text-muted)' }} />
                <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  这道菜附近暂无收录店铺
                </div>
                <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  点击右上角「推荐店铺」上传你的私藏好馆子。
                </p>
              </div>
            ) : (
              dishRestaurants.map((spot) => (
                <article key={spot.id} className="zf-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                        {spot.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1 text-[11px] zf-num">
                        <span
                          className="inline-flex items-center gap-0.5 font-bold"
                          style={{ color: 'var(--accent)' }}
                        >
                          <Star size={11} fill="currentColor" /> {spot.rating.toFixed(1)}
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>
                          人均 ¥{spot.pricePerPerson}
                        </span>
                        <span className="zf-chip px-1.5 py-0.5 text-[10px] font-semibold">
                          距你 {spot.distance}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNavigateSpot(spot.name, spot.distance)}
                      className="zf-btn-primary px-3 py-1.5 text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Navigation size={11} />
                      导航
                    </button>
                  </div>

                  <div
                    className="px-3 py-2 text-[12px] leading-relaxed border-l-2"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      borderColor: 'var(--brand)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {spot.highlight}
                  </div>

                  <div
                    className="flex items-center justify-between text-[11px] pt-1 border-t"
                    style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                  >
                    <span className="flex items-center gap-1 truncate">
                      <MapPin size={11} className="shrink-0" />
                      <span className="truncate">{spot.address}</span>
                    </span>
                    {spot.recommendedBy && (
                      <span className="shrink-0 ml-2 font-medium" style={{ color: 'var(--brand-strong)' }}>
                        by {spot.recommendedBy}
                      </span>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* 用户推荐时令美食表单弹窗 */}
      {showAddDishModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 animate-zf-fade"
          onClick={() => setShowAddDishModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[396px] max-h-[88vh] flex flex-col overflow-hidden animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">RECOMMEND DISH</div>
                <h3 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  推荐我吃到的好菜
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddDishModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={handleAddDishSubmit}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5 space-y-3"
            >
              {/* 可选上传实拍图 */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[12px] font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                    <Camera size={13} style={{ color: 'var(--brand)' }} />
                    美食实拍图（可选）
                  </label>
                  {dishImageUrl && (
                    <button
                      type="button"
                      onClick={() => setDishImageUrl('')}
                      className="text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                    >
                      <Trash2 size={11} /> 移除
                    </button>
                  )}
                </div>
                <input
                  ref={dishFileRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePickDishPhoto}
                  className="hidden"
                />
                {dishImageUrl ? (
                  <img
                    src={dishImageUrl}
                    alt="推荐菜品预览"
                    onClick={() => dishFileRef.current?.click()}
                    className="w-full h-36 object-cover border cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', borderRadius: 'var(--r-media)' }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => dishFileRef.current?.click()}
                    disabled={dishUploading}
                    className="w-full py-5 border border-dashed flex flex-col items-center justify-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 'var(--r-media)',
                    }}
                  >
                    <ImagePlus size={20} style={{ color: 'var(--brand)' }} />
                    <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {dishUploading ? '正在处理图片…' : '从相册上传这道菜的照片'}
                    </span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  推荐菜品名称 *
                </label>
                <input
                  type="text"
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="例如：老北京铜锅涮羊肉 / 腌笃鲜"
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  所属时令季节
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {SEASON_OPTIONS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setDishSeason(s.key)}
                      className={`py-1.5 text-[12px] font-bold cursor-pointer ${
                        dishSeason === s.key ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  推荐理由 / 风味描述
                </label>
                <textarea
                  value={dishDesc}
                  onChange={(e) => setDishDesc(e.target.value)}
                  rows={2}
                  placeholder="说说这道菜为什么在这个季节最值得吃…"
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  关联做法食谱（可选）
                </label>
                <select
                  value={dishRecipeId}
                  onChange={(e) => setDishRecipeId(e.target.value)}
                  className="zf-input w-full px-3 py-2 text-[12.5px]"
                >
                  <option value="">暂不关联（点击自己做将问小厨）</option>
                  {recipes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  风味标签（空格或逗号分隔）
                </label>
                <input
                  type="text"
                  value={dishTagsInput}
                  onChange={(e) => setDishTagsInput(e.target.value)}
                  placeholder="例如：鲜香下饭 聚餐必点"
                  className="zf-input w-full px-3 py-2 text-[12.5px]"
                />
              </div>

              <button
                type="submit"
                disabled={dishUploading}
                className="zf-btn-primary w-full h-11 text-[14px] mt-1 cursor-pointer"
              >
                发布我的时令推荐
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 上传推荐店铺表单弹窗 */}
      {showAddSpotModal && selectedDishForSpots && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 animate-zf-fade"
          onClick={() => setShowAddSpotModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[390px] p-5 animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 mb-3.5 border-b" style={{ borderColor: 'var(--border)' }}>
              <div>
                <div className="zf-eyebrow">RECOMMEND SPOT</div>
                <h3 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  上传我的推荐店铺
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  品尝「{selectedDishForSpots.name}」的口碑好馆子
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSpotModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleAddSpotSubmit} className="space-y-3">
              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  店铺名称 *
                </label>
                <input
                  type="text"
                  value={spotName}
                  onChange={(e) => setSpotName(e.target.value)}
                  placeholder="例如：胡同口老灶家常菜"
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  详细地址
                </label>
                <input
                  type="text"
                  value={spotAddress}
                  onChange={(e) => setSpotAddress(e.target.value)}
                  placeholder={`例如：${profile.city}朝阳区工体北路 66 号`}
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    预估距离
                  </label>
                  <input
                    type="text"
                    value={spotDistance}
                    onChange={(e) => setSpotDistance(e.target.value)}
                    placeholder="如 800m / 1.2km"
                    className="zf-input w-full px-3 py-2 text-[13px] zf-num"
                  />
                </div>
                <div>
                  <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    人均消费（元）
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={999}
                    value={spotPrice}
                    onChange={(e) => setSpotPrice(e.target.value)}
                    className="zf-input w-full px-3 py-2 text-[13px] zf-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  招牌亮点 / 推荐理由
                </label>
                <textarea
                  value={spotHighlight}
                  onChange={(e) => setSpotHighlight(e.target.value)}
                  rows={2}
                  placeholder="说说这家店最值得推荐的风味亮点..."
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              <button
                type="submit"
                className="zf-btn-primary w-full h-11 text-[14px] mt-1 cursor-pointer"
              >
                提交推荐店铺
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default SeasonalEatPage;
