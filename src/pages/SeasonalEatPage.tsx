import React, { useMemo, useState } from 'react';
import {
  ChefHat,
  ChevronLeft,
  Heart,
  MapPin,
  Navigation,
  Plus,
  Star,
  Store,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import type { SeasonalDish } from '../types';

const CITY_OPTIONS = ['北京', '上海', '杭州', '成都', '广州'];

export const SeasonalEatPage: React.FC = () => {
  const {
    profile,
    updateProfile,
    seasonalDishes,
    restaurants,
    addRestaurant,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [sourceFilter, setSourceFilter] = useState<'all' | 'official' | 'user'>('all');
  const [selectedDishForSpots, setSelectedDishForSpots] = useState<SeasonalDish | null>(null);
  const [likedDishIds, setLikedDishIds] = useState<string[]>([]);
  const [showAddSpotModal, setShowAddSpotModal] = useState(false);

  const [spotName, setSpotName] = useState('');
  const [spotAddress, setSpotAddress] = useState('');
  const [spotDistance, setSpotDistance] = useState('800m');
  const [spotPrice, setSpotPrice] = useState('55');
  const [spotHighlight, setSpotHighlight] = useState('');

  const filteredDishes = useMemo(() => {
    return seasonalDishes.filter((d) => {
      if (sourceFilter === 'official') return d.isOfficial;
      if (sourceFilter === 'user') return !d.isOfficial;
      return true;
    });
  }, [seasonalDishes, sourceFilter]);

  const dishRestaurants = useMemo(() => {
    if (!selectedDishForSpots) return [];
    return restaurants.filter((r) => r.dishId === selectedDishForSpots.id);
  }, [restaurants, selectedDishForSpots]);

  const toggleLikeDish = (id: string) => {
    setLikedDishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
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
                : `${profile.city}秋日吃点啥`}
            </h1>
            <p className="text-[11px] truncate zf-num" style={{ color: 'var(--text-muted)' }}>
              {selectedDishForSpots
                ? `共收录 ${dishRestaurants.length} 家同城口碑好店`
                : '当季风味指南 · 既能自己下厨，也能探店品尝'}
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
          <div className="zf-chip px-2 py-1 shrink-0">
            <MapPin size={12} style={{ color: 'var(--brand)' }} />
            <select
              value={profile.city}
              onChange={(e) => {
                updateProfile({ city: e.target.value });
                showToast(`已切换时令城市为「${e.target.value}」`, 'success');
              }}
              className="text-[12px] font-bold bg-transparent outline-none cursor-pointer"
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
        )}
      </header>

      {/* 子视图 A：时令菜品列表 */}
      {!selectedDishForSpots ? (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-20 space-y-4">
          {/* 秋日导语头卡 */}
          <section className="zf-card p-4 space-y-3">
            <div>
              <div className="zf-eyebrow" style={{ color: 'var(--brand-strong)' }}>
                SEASONAL ARCHIVE · {profile.city}
              </div>
              <h2 className="zf-display text-[18px] font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                应季而食，把秋日风味搬上餐桌
              </h2>
              <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                精选本地秋令菜肴，均配有「自己做」定量食谱与「去哪吃」口碑店铺清单。
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              {[
                { id: 'all' as const, label: '全部时令' },
                { id: 'official' as const, label: '官方推荐' },
                { id: 'user' as const, label: '用户力荐' },
              ].map((tab) => {
                const active = sourceFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSourceFilter(tab.id)}
                    className={`px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                      active ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 时令菜品画报卡 */}
          <div className="space-y-3.5">
            {filteredDishes.map((dish) => {
              const spotCount = restaurants.filter((r) => r.dishId === dish.id).length;
              const liked = likedDishIds.includes(dish.id);
              return (
                <article key={dish.id} className="zf-card overflow-hidden animate-zf-pop">
                  <div className="relative border-b" style={{ borderColor: 'var(--border)' }}>
                    <FoodArt kind={dish.art} className="w-full h-36" rounded="rounded-none" showSteam />
                    <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 text-[10px] font-bold text-white"
                        style={{
                          backgroundColor: dish.isOfficial ? 'var(--brand)' : 'var(--surface-contrast)',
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

                    {/* 双入口按钮：自己做 & 去哪吃 */}
                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => navigate({ name: 'recipe-learn', recipeId: dish.recipeId })}
                        className="zf-btn-primary h-10 text-[12.5px] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ChefHat size={14} />
                        自己做
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedDishForSpots(dish)}
                        className="zf-btn-secondary h-10 text-[12.5px] font-bold flex items-center justify-center gap-1.5 zf-num cursor-pointer"
                        style={{ borderColor: 'var(--brand)', color: 'var(--brand-strong)' }}
                      >
                        <Store size={14} />
                        去哪吃 ({spotCount})
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        /* 子视图 B：附近餐厅列表 · 去哪吃 */
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-20 space-y-3.5 animate-zf-pop">
          {/* 当前菜品横卡 */}
          <div className="zf-card p-3 flex items-center gap-3">
            <FoodArt
              kind={selectedDishForSpots.art}
              className="w-16 h-16 shrink-0"
              rounded="rounded-[var(--r-media)]"
            />
            <div className="flex-1 min-w-0">
              <div className="zf-display text-[16px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {selectedDishForSpots.name}
              </div>
              <p className="text-[11px] mt-0.5 line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                {selectedDishForSpots.description}
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate({ name: 'recipe-learn', recipeId: selectedDishForSpots.recipeId })
                }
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
                  点击下方按钮上传你的私藏好馆子。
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

      {/* 「去哪吃」底部固定上传推荐店铺按钮（右侧预留 FloatingChef 浮标安全区） */}
      {selectedDishForSpots && (
        <footer
          className="pl-4 pr-28 pt-3 pb-safe shrink-0 border-t"
          style={{ backgroundColor: 'var(--nav-bg)', borderColor: 'var(--border)' }}
        >
          <button
            type="button"
            onClick={() => setShowAddSpotModal(true)}
            className="zf-btn-secondary w-full h-11 text-[13.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ borderColor: 'var(--brand)', color: 'var(--brand-strong)' }}
          >
            <Plus size={15} strokeWidth={2.5} />
            上传我的推荐店铺
          </button>
        </footer>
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
