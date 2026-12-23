import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChefHat,
  Compass,
  Heart,
  ImagePlus,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Send,
  Sparkles,
  Star,
  Store,
  Sun,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { readAndCompressImage } from '../utils/imageUpload';
import type { SeasonalDish, SeasonType } from '../types';

const SEASON_OPTIONS: Array<{
  key: SeasonType;
  label: string;
  title: string;
  subtitle: string;
  ingredients: Array<{ name: string; tip: string }>;
}> = [
  {
    key: '春',
    label: '春季',
    title: '春日尝鲜',
    subtitle: '青蔬鲜嫩、春鱼肥美，清清爽爽一口春意',
    ingredients: [
      { name: '春笋', tip: '鲜嫩脆爽，焯水去涩后配腊肉或清炒皆宜' },
      { name: '西兰花', tip: '焯水滴两滴油更翠绿，高纤低脂好搭配' },
      { name: '鲜鲈鱼', tip: '春水鱼肥肉质细嫩，清蒸 8 分钟鲜掉眉' },
    ],
  },
  {
    key: '夏',
    label: '夏季',
    title: '夏日解暑',
    subtitle: '轻食果饮与免开火凉拌，酷暑也能清爽开胃',
    ingredients: [
      { name: '台农芒', tip: '果香浓甜，配厚椰乳与红柚粒清爽不腻' },
      { name: '嫩番茄', tip: '酸甜多汁，快炒或做冷汤开胃解暑' },
      { name: '鲜虾仁', tip: '高蛋白低负担，白灼拌温沙拉省火省时' },
    ],
  },
  {
    key: '秋',
    label: '秋季',
    title: '秋日贴膘',
    subtitle: '板栗南瓜配桂花甜汤，温润滋补正当时',
    ingredients: [
      { name: '迁西板栗', tip: '粉糯清甜，炖鸡或糖炒都是秋日灵魂' },
      { name: '贝贝南瓜', tip: '板栗般绵密口感，连皮蒸软打浓汤超治愈' },
      { name: '金桂雪梨', tip: '润燥生津，配酒酿圆子或雪梨汤暖身又清甜' },
    ],
  },
  {
    key: '冬',
    label: '冬季',
    title: '冬日暖锅',
    subtitle: '热气腾腾的砂锅炖菜与暖心甜品，驱寒治愈',
    ingredients: [
      { name: '牛腩肉', tip: '肥瘦相间，配番茄慢炖汤浓肉烂超暖胃' },
      { name: '白萝卜', tip: '冬吃萝卜赛人参，清炖羊肉或排骨鲜甜解腻' },
      { name: '甜酒酿', tip: '微甜暖身，搭配小圆子与桂花捧在手心暖呼呼' },
    ],
  },
];

const CITY_SEASONAL_WEATHER: Record<
  string,
  { weather: string; temp: string; tag: string; intro: string }
> = {
  北京: {
    weather: '晴',
    temp: '18°C',
    tag: '京城秋意 · 润燥贴膘',
    intro: '昼夜温差渐大，胡同里飘着糖炒栗子与桂花香，最适合来一锅粉糯焖菜或热乎暖汤。',
  },
  上海: {
    weather: '多云',
    temp: '21°C',
    tag: '沪上微凉 · 鲜润时味',
    intro: '梧桐落叶伴着微凉秋风，清鲜小炒、糖桂花甜汤与时令河鲜正是一年好时候。',
  },
  杭州: {
    weather: '秋爽',
    temp: '20°C',
    tag: '满城桂香 · 江南清鲜',
    intro: '西湖畔桂香浮动，清蒸鲜鱼、桂花酒酿圆子与嫩笋时蔬温柔解乏。',
  },
  成都: {
    weather: '微风',
    temp: '19°C',
    tag: '巴蜀温润 · 鲜香下饭',
    intro: '微风细雨的盆地秋日，一碗酸甜鲜香的热汤或爽脆小炒最能唤起好胃口。',
  },
  广州: {
    weather: '晴朗',
    temp: '25°C',
    tag: '岭南清润 · 煲汤润燥',
    intro: '微暖晴朗的日子里，少油清蒸与清甜润肺糖水最契合岭南餐桌节奏。',
  },
  深圳: {
    weather: '暖晴',
    temp: '26°C',
    tag: '滨海轻鲜 · 清爽轻食',
    intro: '阳光充沛、海风轻拂，清爽海鲜沙拉、鲜果特调与快手家常菜最受欢迎。',
  },
};

function getDefaultSeason(): SeasonType {
  const m = new Date().getMonth() + 1;
  if (m >= 3 && m <= 5) return '春';
  if (m >= 6 && m <= 8) return '夏';
  if (m >= 9 && m <= 11) return '秋';
  return '冬';
}

function normalizeCityName(city?: string | null): string {
  return (city ?? '').trim().replace(/(特别行政区|市)$/, '');
}

function isSameCity(a?: string | null, b?: string | null): boolean {
  const na = normalizeCityName(a);
  const nb = normalizeCityName(b);
  return Boolean(na && nb && na === nb);
}

function getSeasonalPhoto(dish: SeasonalDish): string | null {
  if (dish.imageUrl) return dish.imageUrl;
  if (dish.art === 'chestnut-chicken') return '/assets/chef/sugar_roasted_chestnuts_1796654605210.jpg';
  if (dish.art === 'pumpkin-soup' || dish.art === 'tomato-beef-soup') {
    return '/assets/chef/autumn_food_contest_banner_1796654603146.jpg';
  }
  if (dish.art === 'garlic-broccoli' || dish.art === 'steamed-fish') {
    return '/assets/chef/creative_bokchoy_dish_1796654604837.jpg';
  }
  if (dish.art === 'fermented-rice-balls' || dish.art === 'osmanthus-latte') {
    return '/assets/chef/creative_pear_drink_1796654603093.jpg';
  }
  if (dish.art === 'caramel-pudding') {
    return '/assets/chef/creative_fig_tart_1796654603536.jpg';
  }
  return null;
}

type GeoStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'coords'; lat: number; lng: number }
  | { kind: 'error'; message: string };

export const SeasonalEatPage: React.FC = () => {
  const {
    profile,
    recipes,
    seasonalDishes,
    addSeasonalDish,
    addSeasonalDishComment,
    isSeasonalDishLiked,
    toggleSeasonalDishLike,
    restaurants,
    addRestaurant,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [selectedSeason, setSelectedSeason] = useState<SeasonType>(getDefaultSeason);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'official' | 'user'>('all');
  const [cityScope, setCityScope] = useState<'all' | 'local'>('all');
  const [selectedDishForSpots, setSelectedDishForSpots] = useState<SeasonalDish | null>(null);
  const [openCommentDishIds, setOpenCommentDishIds] = useState<string[]>(['sd-1']);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submittingCommentDishId, setSubmittingCommentDishId] = useState<string | null>(null);
  const [geoStatus, setGeoStatus] = useState<GeoStatus>({ kind: 'idle' });

  // 推荐时令菜全屏表单
  const [showAddDishPage, setShowAddDishPage] = useState(false);
  const [submittingDish, setSubmittingDish] = useState(false);
  const [dishName, setDishName] = useState('');
  const [dishSeason, setDishSeason] = useState<SeasonType>(getDefaultSeason);
  const [dishDesc, setDishDesc] = useState('');
  const [dishRecipeId, setDishRecipeId] = useState('');
  const [dishTagsInput, setDishTagsInput] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [dishUploading, setDishUploading] = useState(false);
  const dishFileRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 推荐店铺全屏表单
  const [showAddSpotPage, setShowAddSpotPage] = useState(false);
  const [submittingSpot, setSubmittingSpot] = useState(false);
  const [spotName, setSpotName] = useState('');
  const [spotAddress, setSpotAddress] = useState('');
  const [spotDistance, setSpotDistance] = useState('800m');
  const [spotPrice, setSpotPrice] = useState('55');
  const [spotHighlight, setSpotHighlight] = useState('');

  const activeSeasonMeta = useMemo(
    () => SEASON_OPTIONS.find((s) => s.key === selectedSeason) ?? SEASON_OPTIONS[2],
    [selectedSeason]
  );

  const cityMeta = useMemo(
    () =>
      CITY_SEASONAL_WEATHER[profile.city] ?? {
        weather: '晴',
        temp: '20°C',
        tag: `${profile.city} · ${activeSeasonMeta.title}`,
        intro: `${profile.city}当前时令正好，挑选应季新鲜食材在家下厨，或去同城口碑好店尝鲜吧。`,
      },
    [activeSeasonMeta.title, profile.city]
  );

  const seasonSourceDishes = useMemo(() => {
    return seasonalDishes.filter((d) => {
      const dishSeasonKey = d.seasonKey ?? '秋';
      if (dishSeasonKey !== selectedSeason) return false;
      if (sourceFilter === 'official') return d.isOfficial;
      if (sourceFilter === 'user') return !d.isOfficial;
      return true;
    });
  }, [seasonalDishes, selectedSeason, sourceFilter]);

  const localDishes = useMemo(
    () => seasonSourceDishes.filter((d) => isSameCity(d.city, profile.city)),
    [profile.city, seasonSourceDishes]
  );

  const otherCityDishes = useMemo(
    () => seasonSourceDishes.filter((d) => !isSameCity(d.city, profile.city)),
    [profile.city, seasonSourceDishes]
  );

  const visibleDishCount =
    cityScope === 'local' ? localDishes.length : localDishes.length + otherCityDishes.length;

  const dishRestaurants = useMemo(() => {
    if (!selectedDishForSpots) return [];
    return restaurants.filter((r) => r.dishId === selectedDishForSpots.id);
  }, [restaurants, selectedDishForSpots]);

  const toggleCommentPanel = (id: string) => {
    setOpenCommentDishIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmitDishComment = async (dishId: string) => {
    if (submittingCommentDishId === dishId) return;
    const text = (commentInputs[dishId] ?? '').trim();
    if (!text) {
      showToast('写一句对这道菜的真实评价吧', 'warning');
      return;
    }
    setSubmittingCommentDishId(dishId);
    try {
      await addSeasonalDishComment(dishId, text);
      if (!mountedRef.current) return;
      setCommentInputs((prev) => ({ ...prev, [dishId]: '' }));
      if (!openCommentDishIds.includes(dishId)) {
        setOpenCommentDishIds((prev) => [...prev, dishId]);
      }
    } catch {
      // AppContext 已提示错误并回滚，保留用户已输入的风评内容
    } finally {
      if (mountedRef.current) {
        setSubmittingCommentDishId(null);
      }
    }
  };

  const handleRequestGeolocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatus({
        kind: 'error',
        message: '当前浏览器不支持定位功能，请点击「切换城市」手动选择所在城市。',
      });
      return;
    }
    setGeoStatus({ kind: 'loading' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!mountedRef.current) return;
        setGeoStatus({
          kind: 'coords',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        if (!mountedRef.current) return;
        setGeoStatus({
          kind: 'error',
          message: '暂未获得定位权限，你可以直接点击「切换城市」从全国城市列表快速选择。',
        });
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  };

  const handlePickDishPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDishUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 840, 0.78);
      if (!mountedRef.current) return;
      setDishImageUrl(dataUrl);
    } catch (err) {
      if (mountedRef.current) {
        showToast(err instanceof Error ? err.message : '图片读取失败，请重试', 'warning');
      }
    } finally {
      if (mountedRef.current) {
        setDishUploading(false);
      }
    }
  };

  const handleAddDishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingDish) return;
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

    setSubmittingDish(true);
    try {
      await addSeasonalDish({
        city: profile.city,
        season: seasonMeta.title,
        seasonKey: dishSeason,
        name: cleanName,
        description: dishDesc.trim() || '本地吃货亲测好吃的应季佳肴，推荐大家试试！',
        art: matchedRecipe?.art ?? 'chestnut-chicken',
        imageUrl: dishImageUrl || undefined,
        recipeId: matchedRecipe?.id,
        tags:
          customTags.length > 0
            ? ['厨友力荐', ...customTags.slice(0, 2)]
            : ['厨友力荐', seasonMeta.title],
      });

      if (!mountedRef.current) return;
      setSelectedSeason(dishSeason);
      setSourceFilter('all');
      setDishName('');
      setDishDesc('');
      setDishRecipeId('');
      setDishTagsInput('');
      setDishImageUrl('');
      setShowAddDishPage(false);
    } catch {
      // AppContext 已提示错误并回滚，保留表单内容
    } finally {
      if (mountedRef.current) {
        setSubmittingDish(false);
      }
    }
  };

  const handleAddSpotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingSpot || !selectedDishForSpots) return;
    if (!spotName.trim()) {
      showToast('请填写推荐店铺的名称', 'warning');
      return;
    }
    setSubmittingSpot(true);
    try {
      await addRestaurant({
        dishId: selectedDishForSpots.id,
        name: spotName.trim(),
        address: spotAddress.trim() || `${profile.city}市中心美食街 18 号`,
        distance: spotDistance.trim() || '850m',
        rating: 4.9,
        pricePerPerson: Math.max(10, Number(spotPrice) || 50),
        highlight: spotHighlight.trim() || '本地吃货私藏宝藏店，味道地道不踩雷。',
        recommendedBy: profile.nickname,
      });
      if (!mountedRef.current) return;
      setSpotName('');
      setSpotAddress('');
      setSpotDistance('800m');
      setSpotPrice('55');
      setSpotHighlight('');
      setShowAddSpotPage(false);
    } catch {
      // AppContext 已提示错误并回滚，保留表单内容
    } finally {
      if (mountedRef.current) {
        setSubmittingSpot(false);
      }
    }
  };

  const handleCookAtHome = (dish: SeasonalDish) => {
    if (dish.recipeId) {
      navigate({ name: 'recipe-learn', recipeId: dish.recipeId });
    } else {
      navigate({
        name: 'assistant',
        initialPrompt: `教我做「${dish.name}」的家庭简易做法`,
      });
    }
  };

  const citySwitchButton = (
    <button
      type="button"
      onClick={() => navigate({ name: 'city-picker' })}
      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] text-[11.5px] font-semibold cursor-pointer transition-colors"
      aria-label="切换城市"
    >
      <MapPin className="w-3.5 h-3.5 text-[#E99A68]" />
      <span>{profile.city}</span>
    </button>
  );

  // 全屏子视图 1：推荐时令美食
  if (showAddDishPage) {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title={`推荐${profile.city}好菜`}
          subtitle="分享你吃到的应季本地美味"
          onBack={() => setShowAddDishPage(false)}
        />
        <form
          onSubmit={(e) => void handleAddDishSubmit(e)}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-24 space-y-4"
        >
          <div className="bg-white rounded-[22px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[12.5px] font-bold text-[#42483F] inline-flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-[#91A982]" />
                  <span>美食实拍图（可选）</span>
                </label>
                {dishImageUrl && (
                  <button
                    type="button"
                    onClick={() => setDishImageUrl('')}
                    className="text-[11px] text-[#C8643B] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> 移除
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
                  className="w-full h-40 object-cover rounded-[16px] border border-[#E8EFE3] cursor-pointer"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => dishFileRef.current?.click()}
                  disabled={dishUploading}
                  className="w-full py-6 rounded-[16px] border border-dashed border-[#C7D4BF] bg-[#FAFAF6] hover:bg-[#E8EFE3]/40 flex flex-col items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImagePlus className="w-5 h-5 text-[#91A982]" />
                  <span className="text-[12px] font-semibold text-[#5B7350]">
                    {dishUploading ? '正在读取照片…' : '从相册上传这道菜的照片'}
                  </span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                推荐菜品名称 *
              </label>
              <input
                type="text"
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="例如：老北京铜锅涮羊肉 / 杭州片儿川"
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                所属时令季节
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {SEASON_OPTIONS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setDishSeason(s.key)}
                    className={`py-1.5 rounded-xl text-[12px] font-bold cursor-pointer transition-colors ${
                      dishSeason === s.key
                        ? 'bg-[#91A982] text-white'
                        : 'bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                推荐理由 / 风味描述
              </label>
              <textarea
                value={dishDesc}
                onChange={(e) => setDishDesc(e.target.value)}
                rows={2}
                placeholder="说说这道菜为什么适合这个季节吃..."
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                关联站内食谱（可选，便于「自己做」）
              </label>
              <select
                value={dishRecipeId}
                onChange={(e) => setDishRecipeId(e.target.value)}
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              >
                <option value="">不关联（由小厨助手智能生成家庭做法）</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}（{r.cookTime} 分钟）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                风味标签（空格或逗号分隔）
              </label>
              <input
                type="text"
                value={dishTagsInput}
                onChange={(e) => setDishTagsInput(e.target.value)}
                placeholder="例如：暖胃 鲜甜 老字号"
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingDish}
            className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[14px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] cursor-pointer transition-colors disabled:opacity-60"
          >
            {submittingDish ? '正在提交…' : '提交时令推荐'}
          </button>
        </form>
      </div>
    );
  }

  // 全屏子视图 2：推荐宝藏好店
  if (showAddSpotPage && selectedDishForSpots) {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title="补充宝藏好店"
          subtitle={`为「${selectedDishForSpots.name}」推荐 ${profile.city} 门店`}
          onBack={() => setShowAddSpotPage(false)}
        />
        <form
          onSubmit={(e) => void handleAddSpotSubmit(e)}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-24 space-y-4"
        >
          <div className="bg-white rounded-[22px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                店铺名称 *
              </label>
              <input
                type="text"
                value={spotName}
                onChange={(e) => setSpotName(e.target.value)}
                placeholder="例如：胡同老味道栗子烧鸡馆"
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                详细地址 / 商圈
              </label>
              <input
                type="text"
                value={spotAddress}
                onChange={(e) => setSpotAddress(e.target.value)}
                placeholder={`例如：${profile.city}鼓楼大街 66 号`}
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                  大致距离
                </label>
                <input
                  type="text"
                  value={spotDistance}
                  onChange={(e) => setSpotDistance(e.target.value)}
                  placeholder="如 800m"
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>
              <div>
                <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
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
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                必点亮点 / 口碑推荐语
              </label>
              <textarea
                value={spotHighlight}
                onChange={(e) => setSpotHighlight(e.target.value)}
                rows={2}
                placeholder="例如：现炒板栗软糯香甜，汤汁拌米饭一绝！"
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingSpot}
            className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[14px] font-bold shadow-[0_6px_18px_rgba(145,169,130,0.3)] cursor-pointer transition-colors disabled:opacity-60"
          >
            {submittingSpot ? '正在提交…' : '提交店铺推荐'}
          </button>
        </form>
      </div>
    );
  }

  // 全屏子视图 3：去哪吃（口碑好店）
  if (selectedDishForSpots) {
    const spotDishPhoto = getSeasonalPhoto(selectedDishForSpots);
    const dishCityLabel = selectedDishForSpots.city || profile.city;
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title="去哪吃"
          subtitle={`${dishCityLabel} · ${selectedDishForSpots.name}`}
          onBack={() => setSelectedDishForSpots(null)}
          rightSlot={citySwitchButton}
        />

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-3 pb-28 space-y-4">
          {/* 当前菜品概览卡 */}
          <section className="bg-[#E8EFE3]/75 rounded-[20px] p-3.5 border border-[#91A982]/20 flex items-center gap-3">
            {spotDishPhoto ? (
              <img
                src={spotDishPhoto}
                alt={selectedDishForSpots.name}
                className="w-20 h-20 rounded-[14px] object-cover shrink-0 border border-white"
              />
            ) : (
              <FoodArt
                kind={selectedDishForSpots.art}
                className="w-20 h-20 shrink-0"
                rounded="rounded-[14px]"
              />
            )}
            <div className="flex-1 min-w-0">
              <h2 className="text-[16.5px] font-bold text-[#42483F] truncate">
                {selectedDishForSpots.name}
              </h2>
              <p className="text-[12px] text-[#687063] mt-0.5 line-clamp-2">
                {selectedDishForSpots.description}
              </p>
              <button
                type="button"
                onClick={() => handleCookAtHome(selectedDishForSpots)}
                className="mt-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white text-[#5B7350] text-[11px] font-semibold cursor-pointer shadow-2xs"
              >
                <ChefHat className="w-3 h-3" />
                <span>想自己下厨？查看做法</span>
              </button>
            </div>
          </section>

          {/* 附近好店列表 */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[14.5px] font-bold text-[#42483F]">
                {dishCityLabel} 口碑好店
              </h3>
              <span className="text-[11.5px] text-[#8A9185] zf-num">
                共 {dishRestaurants.length} 家
              </span>
            </div>

            {dishRestaurants.length === 0 ? (
              <div className="bg-white rounded-[20px] p-6 border border-[#E8EFE3] text-center space-y-2">
                <Store className="w-6 h-6 mx-auto text-[#91A982]" />
                <div className="text-[14px] font-bold text-[#42483F]">
                  这道菜附近暂未收录门店
                </div>
                <p className="text-[12px] text-[#8A9185]">
                  点击下方按钮，分享你在「{profile.city}」吃过的宝藏好店吧！
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {dishRestaurants.map((spot) => (
                  <article
                    key={spot.id}
                    className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] shadow-[0_2px_10px_rgba(66,72,63,0.04)] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-[15px] font-bold text-[#42483F] leading-snug">
                          {spot.name}
                        </h4>
                        <div className="flex items-center gap-2 mt-1 text-[11.5px] zf-num flex-wrap">
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#D88246]">
                            <Star className="w-3 h-3 fill-current" />
                            {spot.rating.toFixed(1)}
                          </span>
                          <span className="text-[#687063]">人均 ¥{spot.pricePerPerson}</span>
                          <span className="px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[10.5px] font-semibold">
                            距你 {spot.distance}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          showToast(`正在模拟地图导航前往「${spot.name}」（距你 ${spot.distance}）`, 'info')
                        }
                        className="px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>导航</span>
                      </button>
                    </div>

                    <div className="px-3 py-2 rounded-xl bg-[#FAFAF6] border-l-2 border-[#91A982] text-[12px] text-[#42483F] leading-relaxed">
                      {spot.highlight}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#8A9185] pt-1 border-t border-[#F2F5EE]">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{spot.address}</span>
                      </span>
                      {spot.recommendedBy && (
                        <span className="shrink-0 ml-2 font-medium text-[#5B7350]">
                          推荐人：{spot.recommendedBy}
                        </span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* 底部推荐店铺按钮 */}
        <div className="shrink-0 p-3.5 bg-[#FAFAF6]/95 border-t border-[#E8EFE3]">
          <button
            type="button"
            onClick={() => setShowAddSpotPage(true)}
            className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[13.5px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <span>我还知道这些店里也能吃到</span>
            <Plus className="w-4 h-4" strokeWidth={2.5} />
          </button>
        </div>
      </div>
    );
  }

  const renderDishCard = (dish: SeasonalDish) => {
    const spotCount = restaurants.filter((r) => r.dishId === dish.id).length;
    const liked = isSeasonalDishLiked(dish.id);
    const comments = dish.comments ?? [];
    const commentsOpen = openCommentDishIds.includes(dish.id);
    const photo = getSeasonalPhoto(dish);
    const isLocalDish = isSameCity(dish.city, profile.city);
    const displayCity = dish.city?.trim() || '全国';
    const isSubmittingComment = submittingCommentDishId === dish.id;

    return (
      <article
        key={dish.id}
        className="bg-white rounded-[22px] overflow-hidden border border-[#E8EFE3] shadow-[0_3px_14px_rgba(66,72,63,0.05)]"
      >
        <div className="relative h-40 bg-[#E8EFE3]">
          {photo ? (
            <img
              src={photo}
              alt={dish.name}
              className="w-full h-full object-cover block"
            />
          ) : (
            <FoodArt
              kind={dish.art}
              className="w-full h-full"
              rounded="rounded-none"
              showSteam
            />
          )}
          <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                dish.isOfficial
                  ? 'bg-[#91A982] text-white'
                  : 'bg-white/95 text-[#5B7350]'
              }`}
            >
              {dish.isOfficial ? '官方精选' : `厨友力荐 · ${dish.author}`}
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                isLocalDish
                  ? 'bg-[#FDF1E8]/95 text-[#A45D41]'
                  : 'bg-white/90 text-[#687063]'
              }`}
            >
              {isLocalDish ? `${displayCity} · 本城` : `${displayCity}风味`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void toggleSeasonalDishLike(dish.id).catch(() => {})}
            className={`absolute top-2.5 right-3 px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 zf-num cursor-pointer shadow-2xs transition-colors ${
              liked
                ? 'bg-[#FDF0EA] text-[#E99A68]'
                : 'bg-white/95 text-[#687063]'
            }`}
          >
            <Heart className="w-3 h-3" fill={liked ? 'currentColor' : 'none'} />
            <span>{dish.likes}</span>
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16.5px] font-bold text-[#42483F]">{dish.name}</h3>
              <span className="text-[11px] text-[#8A9185] shrink-0">
                {displayCity} · {dish.season}
              </span>
            </div>
            <p className="text-[12px] text-[#687063] mt-1 leading-relaxed">
              {dish.description}
            </p>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {dish.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063] text-[10.5px]"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 自己做 / 去哪吃 / 风评 */}
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#F0F4EC]">
            <button
              type="button"
              onClick={() => handleCookAtHome(dish)}
              className="h-9 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <ChefHat className="w-3.5 h-3.5" />
              <span>自己做</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedDishForSpots(dish)}
              className="h-9 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[12px] font-bold inline-flex items-center justify-center gap-1 zf-num cursor-pointer transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              <span>去哪吃({spotCount})</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCommentPanel(dish.id)}
              className={`h-9 rounded-full text-[12px] font-semibold inline-flex items-center justify-center gap-1 zf-num cursor-pointer transition-colors ${
                commentsOpen
                  ? 'bg-[#E8EFE3] text-[#42483F]'
                  : 'bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063]'
              }`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>风评({comments.length})</span>
            </button>
          </div>

          {/* 展开的食客风评区 */}
          {commentsOpen && (
            <div className="bg-[#FAFAF6] rounded-[16px] p-3 border border-[#E8EFE3] space-y-2.5 animate-zf-fade">
              <div className="flex items-center justify-between">
                <span className="text-[11.5px] font-bold text-[#42483F]">
                  食客真实风评
                </span>
                <span className="text-[10.5px] text-[#8A9185] zf-num">
                  {comments.length} 条评价
                </span>
              </div>

              {comments.length === 0 ? (
                <p className="text-[11.5px] text-[#8A9185] py-1">
                  还没有评价，吃过这道菜的话来说说真实口感吧～
                </p>
              ) : (
                <div className="space-y-2">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="bg-white rounded-xl px-3 py-2 border border-[#E8EFE3] text-[11.5px]"
                    >
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <span className="font-semibold text-[#42483F]">
                          {c.avatar} {c.author}
                        </span>
                        <span className="text-[10px] text-[#8A9185] zf-num">
                          {c.createdAt}
                        </span>
                      </div>
                      <p className="text-[#687063] leading-relaxed">{c.content}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-0.5">
                <input
                  type="text"
                  value={commentInputs[dish.id] ?? ''}
                  disabled={isSubmittingComment}
                  onChange={(e) =>
                    setCommentInputs((prev) => ({
                      ...prev,
                      [dish.id]: e.target.value,
                    }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSubmitDishComment(dish.id);
                    }
                  }}
                  placeholder="写下你的真实口味评价…"
                  className="zf-input flex-1 px-3 py-1.5 text-[12px]"
                />
                <button
                  type="button"
                  disabled={isSubmittingComment}
                  onClick={() => void handleSubmitDishComment(dish.id)}
                  className="px-3 py-1.5 rounded-full bg-[#91A982] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <Send className="w-3 h-3" />
                  <span>{isSubmittingComment ? '发送中' : '发送'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
      <SubPageHeader
        title={`${profile.city}吃点啥`}
        subtitle={`${activeSeasonMeta.label}时令`}
        onBack={goBack}
        rightSlot={citySwitchButton}
      />

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-3 pb-24 space-y-4">
        {/* 1. 城市时令与天气概览卡 */}
        <section className="bg-white rounded-[22px] p-4 border border-[#E8EFE3] shadow-[0_3px_14px_rgba(66,72,63,0.05)] space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[19px] font-bold text-[#42483F]">{profile.city}</h2>
                <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-semibold">
                  {cityMeta.tag}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1.5 text-[12px] text-[#687063]">
                <span className="inline-flex items-center gap-1 font-medium text-[#5B7350]">
                  <Sparkles className="w-3.5 h-3.5" />
                  {activeSeasonMeta.title}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 zf-num">
                  <Sun className="w-3.5 h-3.5 text-[#D88246]" />
                  {cityMeta.weather} {cityMeta.temp}
                </span>
              </div>
            </div>
          </div>

          <p className="text-[12px] text-[#687063] leading-relaxed">{cityMeta.intro}</p>

          {/* 切换城市 + 定位 */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate({ name: 'city-picker' })}
              className="flex-1 py-2 px-3 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-[#5B7350]" />
              <span>切换城市</span>
            </button>
            <button
              type="button"
              onClick={handleRequestGeolocation}
              disabled={geoStatus.kind === 'loading'}
              className="flex-1 py-2 px-3 rounded-full bg-[#FAFAF6] hover:bg-[#E8EFE3]/55 border border-[#D8E1D2] text-[#42483F] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
            >
              <LocateFixed className="w-3.5 h-3.5 text-[#A45D41]" />
              <span>{geoStatus.kind === 'loading' ? '定位中…' : '获取当前位置'}</span>
            </button>
          </div>

          {geoStatus.kind === 'coords' && (
            <div className="bg-[#F7EFE8]/90 border border-[#E99A68]/35 rounded-[14px] p-3 text-[12px] text-[#6E513B] space-y-2">
              <p className="leading-relaxed">
                已获取位置坐标（{geoStatus.lat.toFixed(3)}, {geoStatus.lng.toFixed(3)}）。点击下方确认或切换所在城市：
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => navigate({ name: 'city-picker' })}
                  className="px-3 py-1 rounded-full bg-[#E99A68] text-[#42483F] text-[11.5px] font-semibold cursor-pointer"
                >
                  去选择城市
                </button>
                <button
                  type="button"
                  onClick={() => setGeoStatus({ kind: 'idle' })}
                  className="px-2.5 py-1 rounded-full bg-white text-[#7A8375] text-[11.5px] cursor-pointer"
                >
                  保留「{profile.city}」
                </button>
              </div>
            </div>
          )}

          {geoStatus.kind === 'error' && (
            <div className="bg-[#FDF0EA] border border-[#E99A68]/40 rounded-[14px] p-3 text-[12px] text-[#9E492D] flex items-center justify-between gap-2">
              <span className="leading-relaxed">{geoStatus.message}</span>
              <button
                type="button"
                onClick={() => navigate({ name: 'city-picker' })}
                className="px-2.5 py-1 rounded-full bg-white text-[#9E492D] text-[11px] font-semibold shrink-0 cursor-pointer"
              >
                选城市
              </button>
            </div>
          )}

          {/* 当季时令好食材 */}
          <div className="pt-2 border-t border-[#E8EFE3] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-[#42483F] inline-flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-[#5B7350]" />
                <span>{activeSeasonMeta.label}好食材</span>
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {SEASON_OPTIONS.map((s) => {
                const active = selectedSeason === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSelectedSeason(s.key)}
                    className={`py-1.5 rounded-xl text-[12px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#91A982] text-white shadow-2xs'
                        : 'bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063]'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {activeSeasonMeta.ingredients.map((ing) => (
                <div
                  key={ing.name}
                  className="bg-[#FAFAF6] rounded-[14px] p-2 border border-[#E8EFE3]"
                >
                  <div className="text-[12px] font-bold text-[#42483F] truncate">{ing.name}</div>
                  <p className="text-[10.5px] text-[#7A8375] mt-0.5 line-clamp-2 leading-snug">
                    {ing.tip}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 2. 筛选条 + 菜品画报卡 */}
        <section className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[
                  { id: 'all' as const, label: '全部风味' },
                  { id: 'official' as const, label: '官方精选' },
                  { id: 'user' as const, label: '厨友力荐' },
                ].map((tab) => {
                  const active = sourceFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSourceFilter(tab.id)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#42483F] text-white'
                          : 'bg-white border border-[#E8EFE3] text-[#687063]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-[11px] text-[#8A9185] zf-num">共 {visibleDishCount} 道</span>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all' as const, label: '全部城市（本城优先）' },
                  { id: 'local' as const, label: `仅看${profile.city} (${localDishes.length})` },
                ] as const
              ).map((scope) => {
                const active = cityScope === scope.id;
                return (
                  <button
                    key={scope.id}
                    type="button"
                    onClick={() => setCityScope(scope.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors zf-num ${
                      active
                        ? 'bg-[#E8EFE3] text-[#42483F] border border-[#91A982]'
                        : 'bg-white text-[#7A8375] border border-[#E8EFE3]'
                    }`}
                  >
                    {scope.label}
                  </button>
                );
              })}
            </div>
          </div>

          {visibleDishCount === 0 ? (
            <div className="bg-white rounded-[22px] p-7 border border-[#E8EFE3] text-center space-y-2.5">
              <div className="text-[14px] font-bold text-[#42483F]">
                {cityScope === 'local'
                  ? `「${profile.city}」${activeSeasonMeta.label}暂无本地收录菜品`
                  : `${activeSeasonMeta.label}暂无符合筛选的菜品`}
              </div>
              <p className="text-[12px] text-[#8A9185]">
                点击下方「推荐本地好菜」，分享你在这个季节最爱吃的一道美味吧！
              </p>
              {cityScope === 'local' && otherCityDishes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCityScope('all')}
                  className="px-4 py-1.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
                >
                  查看全国 / 其他城市推荐（{otherCityDishes.length} 道）
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {localDishes.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[12.5px] font-bold text-[#42483F] inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#E99A68]" />
                      <span>{profile.city} · 本城时令推荐</span>
                    </span>
                    <span className="text-[11px] text-[#8A9185] zf-num">
                      {localDishes.length} 道
                    </span>
                  </div>
                  <div className="space-y-3.5">{localDishes.map(renderDishCard)}</div>
                </div>
              )}

              {cityScope === 'all' && localDishes.length === 0 && otherCityDishes.length > 0 && (
                <div className="bg-[#FDF1E8]/75 rounded-[18px] px-3.5 py-3 border border-[#E99A68]/30 flex items-center justify-between gap-2.5">
                  <p className="text-[11.5px] text-[#6E513B] leading-relaxed">
                    「{profile.city}」{activeSeasonMeta.label}暂未收录本地时令菜，先为你推荐全国其他城市当季美味～
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDishSeason(selectedSeason);
                      setShowAddDishPage(true);
                    }}
                    className="px-2.5 py-1 rounded-full bg-white text-[#A45D41] text-[11px] font-bold shrink-0 cursor-pointer border border-[#E99A68]/35"
                  >
                    我来推荐
                  </button>
                </div>
              )}

              {cityScope === 'all' && otherCityDishes.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[12.5px] font-bold text-[#42483F] inline-flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5 text-[#6E8760]" />
                      <span>全国 / 其他城市时令精选</span>
                    </span>
                    <span className="text-[11px] text-[#8A9185] zf-num">
                      {otherCityDishes.length} 道
                    </span>
                  </div>
                  <div className="space-y-3.5">{otherCityDishes.map(renderDishCard)}</div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 底部推荐美食按钮 */}
      <div className="shrink-0 p-3.5 bg-[#FAFAF6]/95 border-t border-[#E8EFE3]">
        <button
          type="button"
          onClick={() => {
            setDishSeason(selectedSeason);
            setShowAddDishPage(true);
          }}
          className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[14px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          <span>推荐「{profile.city}」时令好菜</span>
        </button>
      </div>
    </div>
  );
};

export default SeasonalEatPage;
