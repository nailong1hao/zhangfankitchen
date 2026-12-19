import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChefHat,
  Coffee,
  Dessert,
  Film,
  Heart,
  ImagePlus,
  Lock,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CREATIVE_SUBCATEGORIES } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { SeasoningSpoonGuideCard } from '../components/kitchen/MeasureVisual';
import { readAndCompressImage } from '../utils/imageUpload';
import type { CreativeCategory, CreativeItem, FoodArtKind } from '../types';

export interface CreativePageProps {
  initialCategory?: CreativeCategory;
}

const CATEGORY_TABS: Array<{
  id: CreativeCategory;
  label: string;
  shortLabel: string;
  coverImage: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'drink',
    label: '创意饮品',
    shortLabel: '饮品',
    coverImage: '/assets/chef/creative_pear_drink_1796654603093.jpg',
    icon: <Coffee className="w-3.5 h-3.5" />,
  },
  {
    id: 'dessert',
    label: '创意甜品',
    shortLabel: '甜品',
    coverImage: '/assets/chef/creative_fig_tart_1796654603536.jpg',
    icon: <Dessert className="w-3.5 h-3.5" />,
  },
  {
    id: 'dish',
    label: '创意菜肴',
    shortLabel: '菜肴',
    coverImage: '/assets/chef/creative_bokchoy_dish_1796654604837.jpg',
    icon: <UtensilsCrossed className="w-3.5 h-3.5" />,
  },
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

function getCreativeCardImage(item: CreativeItem, idx: number): string {
  if (item.category === 'drink') {
    return idx % 2 === 0
      ? '/assets/chef/creative_pear_drink_1796654603093.jpg'
      : '/assets/chef/sugar_roasted_chestnuts_1796654605210.jpg';
  }
  if (item.category === 'dessert') {
    return idx % 2 === 0
      ? '/assets/chef/creative_fig_tart_1796654603536.jpg'
      : '/assets/chef/autumn_food_contest_banner_1796654603146.jpg';
  }
  return idx % 2 === 0
    ? '/assets/chef/creative_bokchoy_dish_1796654604837.jpg'
    : '/assets/chef/autumn_food_contest_banner_1796654603146.jpg';
}

const CREATIVE_LIKES_KEY_PREFIX = 'zhangfan_creative_likes_v1';
const CREATIVE_COVERS_KEY_PREFIX = 'zhangfan_creative_covers_v1';

function getScopedStorageKey(prefix: string, userId?: string | null): string | null {
  const clean = userId?.trim();
  return clean ? `${prefix}:${clean}` : null;
}

function readCreativeLikes(userId?: string | null): string[] {
  const key = getScopedStorageKey(CREATIVE_LIKES_KEY_PREFIX, userId);
  if (!key) return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function writeCreativeLikes(userId: string | null | undefined, ids: string[]): void {
  const key = getScopedStorageKey(CREATIVE_LIKES_KEY_PREFIX, userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

function readCreativeCovers(userId?: string | null): Record<string, string> {
  const key = getScopedStorageKey(CREATIVE_COVERS_KEY_PREFIX, userId);
  if (!key) return {};
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string' && v.trim() && !v.trim().toLowerCase().startsWith('blob:')) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeCreativeCovers(
  userId: string | null | undefined,
  covers: Record<string, string>
): void {
  const key = getScopedStorageKey(CREATIVE_COVERS_KEY_PREFIX, userId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(covers));
  } catch {
    // ignore storage quota errors
  }
}

export const CreativePage: React.FC<CreativePageProps> = ({ initialCategory = 'drink' }) => {
  const { authUser, creatives, unlockCreative, addCreative, goBack, navigate, showToast } = useApp();

  const [category, setCategory] = useState<CreativeCategory>(initialCategory);
  const [subCategory, setSubCategory] = useState<string>('全部');
  const [searchText, setSearchText] = useState('');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [likedIds, setLikedIds] = useState<string[]>(() => readCreativeLikes(authUser?.id));
  const [showPublishPage, setShowPublishPage] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unlockingId, setUnlockingId] = useState<string | null>(null);

  // 发布自创表单状态
  const [pubCategory, setPubCategory] = useState<CreativeCategory>(initialCategory);
  const [pubSubCategory, setPubSubCategory] = useState<string>(
    CREATIVE_SUBCATEGORIES[initialCategory][0]
  );
  const [pubTitle, setPubTitle] = useState('');
  const [pubSummary, setPubSummary] = useState('');
  const [pubIngredientsText, setPubIngredientsText] = useState('');
  const [pubStepsText, setPubStepsText] = useState('');
  const [pubIsPaid, setPubIsPaid] = useState(false);
  const [pubPriceInput, setPubPriceInput] = useState<string>('');
  const [pubArt, setPubArt] = useState<FoodArtKind>(ART_OPTIONS_BY_CAT[initialCategory][0].kind);
  const [pubCoverUrl, setPubCoverUrl] = useState('');
  const [pubCoverUploading, setPubCoverUploading] = useState(false);
  const [customCoversById, setCustomCoversById] = useState<Record<string, string>>(() =>
    readCreativeCovers(authUser?.id)
  );
  const [pubVideoUrl, setPubVideoUrl] = useState('');
  const [pubVideoName, setPubVideoName] = useState('');
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const videoBlobUrlRef = useRef<string | null>(null);

  const revokeLocalVideoBlob = useCallback(() => {
    if (videoBlobUrlRef.current) {
      URL.revokeObjectURL(videoBlobUrlRef.current);
      videoBlobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    setLikedIds(readCreativeLikes(authUser?.id));
    setCustomCoversById(readCreativeCovers(authUser?.id));
  }, [authUser?.id]);

  useEffect(() => {
    return () => {
      revokeLocalVideoBlob();
    };
  }, [revokeLocalVideoBlob]);

  const currentSubCategories = CREATIVE_SUBCATEGORIES[category];
  const currentCatMeta = CATEGORY_TABS.find((c) => c.id === category) ?? CATEGORY_TABS[0];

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

  const openPublishForm = () => {
    revokeLocalVideoBlob();
    setPubCategory(category);
    setPubSubCategory(
      subCategory !== '全部' ? subCategory : CREATIVE_SUBCATEGORIES[category][0]
    );
    setPubArt(ART_OPTIONS_BY_CAT[category][0].kind);
    setPubCoverUrl('');
    setPubPriceInput('');
    setPubVideoUrl('');
    setPubVideoName('');
    setShowPublishPage(true);
  };

  const closePublishForm = () => {
    if (publishing) return;
    revokeLocalVideoBlob();
    setPubVideoUrl('');
    setPubVideoName('');
    setShowPublishPage(false);
  };

  const handleToggleLike = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const exists = likedIds.includes(id);
    const next = exists ? likedIds.filter((x) => x !== id) : [...likedIds, id];
    setLikedIds(next);
    writeCreativeLikes(authUser?.id, next);
  };

  const handleUnlockCreative = async (id: string) => {
    if (unlockingId) return;
    setUnlockingId(id);
    try {
      await unlockCreative(id);
    } catch {
      // AppContext 已提示错误并回滚状态
    } finally {
      setUnlockingId(null);
    }
  };

  const handlePickCoverImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPubCoverUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 840, 0.78);
      setPubCoverUrl(dataUrl);
      showToast('已选好相册封面图', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '封面图读取失败，请重试', 'warning');
    } finally {
      setPubCoverUploading(false);
    }
  };

  const handlePickVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast('请选择本地视频文件', 'warning');
      return;
    }
    revokeLocalVideoBlob();
    const url = URL.createObjectURL(file);
    videoBlobUrlRef.current = url;
    setPubVideoUrl(url);
    setPubVideoName(file.name);
    showToast(`已载入本地视频预览「${file.name}」（仅本地预览，提交需填视频直链）`, 'info');
  };

  const handlePublishSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    const cleanTitle = pubTitle.trim();
    if (!cleanTitle) {
      showToast('请输入自创作品名称', 'warning');
      return;
    }
    const cleanIngredients = pubIngredientsText.trim();
    const cleanSteps = pubStepsText.trim();
    if (!cleanIngredients || !cleanSteps) {
      showToast('请填写所需食材与制作步骤', 'warning');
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

    const rawVideo = pubVideoUrl.trim();
    const isLocalBlobVideo = rawVideo.toLowerCase().startsWith('blob:');
    const persistentVideoUrl = rawVideo && !isLocalBlobVideo ? rawVideo : undefined;

    setPublishing(true);
    try {
      const created = await addCreative({
        category: pubCategory,
        subCategory: pubSubCategory,
        title: cleanTitle,
        summary: pubSummary.trim() || '我的独家厨房灵感，简洁易做风味出众。',
        ingredients: cleanIngredients,
        steps: cleanSteps,
        art: pubArt,
        isPaid: pubIsPaid,
        price: parsedPrice,
        tags: [pubSubCategory, pubIsPaid ? '原创私房' : '免费分享'],
        videoUrl: persistentVideoUrl,
      });

      if (pubCoverUrl && !pubCoverUrl.trim().toLowerCase().startsWith('blob:')) {
        const nextCovers = { ...customCoversById, [created.id]: pubCoverUrl };
        setCustomCoversById(nextCovers);
        writeCreativeCovers(authUser?.id, nextCovers);
      }

      revokeLocalVideoBlob();
      setCategory(pubCategory);
      setSubCategory(pubSubCategory);
      setPubTitle('');
      setPubSummary('');
      setPubIngredientsText('');
      setPubStepsText('');
      setPubIsPaid(false);
      setPubPriceInput('');
      setPubCoverUrl('');
      setPubVideoUrl('');
      setPubVideoName('');
      setShowPublishPage(false);
    } catch {
      // AppContext 已弹出错误提示并回滚，保留当前表单输入以便用户重试
    } finally {
      setPublishing(false);
    }
  };

  // 全屏子视图 1：发表自创配方
  if (showPublishPage) {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title="发表我的自创配方"
          onBack={closePublishForm}
        />

        <form
          onSubmit={(e) => void handlePublishSubmit(e)}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-24 space-y-4"
        >
          <div className="bg-white rounded-[22px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                作品大类
              </label>
              <div className="grid grid-cols-3 gap-2">
                {CATEGORY_TABS.map((c) => {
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
                      className={`py-2 rounded-xl text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#91A982] text-white'
                          : 'bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063]'
                      }`}
                    >
                      {c.icon}
                      <span>{c.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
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
                      className={`px-3 py-1 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#42483F] text-white'
                          : 'bg-[#E8EFE3]/80 text-[#5C6657]'
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                作品名称 *
              </label>
              <input
                type="text"
                value={pubTitle}
                onChange={(e) => setPubTitle(e.target.value)}
                placeholder="例如：海盐焦糖冰摇生椰拿铁"
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                灵感亮点
              </label>
              <input
                type="text"
                value={pubSummary}
                onChange={(e) => setPubSummary(e.target.value)}
                placeholder="一句话描述这道创意作品的风味特点"
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            {/* 自然语言食材输入 */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[12.5px] font-bold text-[#42483F]">
                  所需食材 *
                </label>
                <span className="text-[10.5px] text-[#5B7350] bg-[#E8EFE3] px-2 py-0.5 rounded-full">
                  支持自然语言自动拆分
                </span>
              </div>
              <textarea
                value={pubIngredientsText}
                onChange={(e) => setPubIngredientsText(e.target.value)}
                rows={2}
                placeholder="例如：雪梨1个 银耳半朵 冰糖15g 桂花1小勺"
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>

            {/* 制作步骤 */}
            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1">
                制作步骤 *
              </label>
              <textarea
                value={pubStepsText}
                onChange={(e) => setPubStepsText(e.target.value)}
                rows={3}
                placeholder="可以直接按行写，或自然写出每一步做法，例如：&#10;1. 雪梨切块与泡发银耳同煮 20 分钟&#10;2. 放入冰糖融化后撒干桂花即可"
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>

            {/* 可选上传制作视频 */}
            <div className="bg-[#FAFAF6] rounded-[16px] p-3.5 border border-[#E8EFE3] space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-bold text-[#42483F] inline-flex items-center gap-1.5">
                  <Film className="w-4 h-4 text-[#E99A68]" />
                  <span>制作过程视频（选填）</span>
                </label>
                {pubVideoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      revokeLocalVideoBlob();
                      setPubVideoUrl('');
                      setPubVideoName('');
                    }}
                    className="text-[11px] text-[#C8643B] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> 移除视频
                  </button>
                )}
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                onChange={handlePickVideo}
                className="hidden"
              />

              {pubVideoUrl ? (
                <div className="space-y-1.5">
                  <video
                    src={pubVideoUrl}
                    controls
                    playsInline
                    className="w-full max-h-48 rounded-[14px] bg-black/90 object-contain"
                  />
                  {pubVideoName && (
                    <div className="text-[11px] text-[#5B7350] space-y-0.5">
                      <div className="truncate">已选本地视频预览：{pubVideoName}</div>
                      <div className="text-[10.5px] text-[#8A9185]">
                        本地视频仅用于当前预览，如需持久保存请填视频链接
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full py-4 rounded-[14px] border border-dashed border-[#C7D4BF] bg-white hover:bg-[#E8EFE3]/40 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#91A982]" />
                  <span className="text-[12px] font-semibold text-[#5B7350]">
                    点击从本地选择演示视频
                  </span>
                </button>
              )}

              <input
                type="url"
                value={pubVideoUrl.startsWith('blob:') ? '' : pubVideoUrl}
                onChange={(e) => {
                  revokeLocalVideoBlob();
                  setPubVideoName('');
                  setPubVideoUrl(e.target.value);
                }}
                placeholder="或粘贴视频链接（选填）"
                className="zf-input w-full px-3 py-2 text-[12px]"
              />
            </div>

            {/* 相册封面图上传 + 快捷插画风格 */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-bold text-[#42483F] inline-flex items-center gap-1.5">
                  <ImagePlus className="w-4 h-4 text-[#91A982]" />
                  <span>作品封面图（从相册上传）</span>
                </label>
                {pubCoverUrl && (
                  <button
                    type="button"
                    onClick={() => setPubCoverUrl('')}
                    className="text-[11px] text-[#C8643B] inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> 移除封面
                  </button>
                )}
              </div>

              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handlePickCoverImage}
                className="hidden"
              />

              {pubCoverUrl ? (
                <img
                  src={pubCoverUrl}
                  alt="自创封面预览"
                  onClick={() => coverInputRef.current?.click()}
                  className="w-full h-40 object-cover rounded-[16px] border border-[#E8EFE3] cursor-pointer"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={pubCoverUploading}
                  className="w-full py-4 rounded-[14px] border border-dashed border-[#C7D4BF] bg-[#FAFAF6] hover:bg-[#E8EFE3]/40 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[#91A982]" />
                  <span className="text-[12px] font-semibold text-[#5B7350]">
                    {pubCoverUploading ? '正在读取封面图…' : '点击从相册选择封面实拍图'}
                  </span>
                </button>
              )}

              <div>
                <div className="text-[11px] font-semibold text-[#8A9185] mb-1.5">
                  或选一个默认插画配图
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {ART_OPTIONS_BY_CAT[pubCategory].map((opt) => {
                    const active = !pubCoverUrl && pubArt === opt.kind;
                    return (
                      <button
                        key={opt.kind}
                        type="button"
                        onClick={() => {
                          setPubCoverUrl('');
                          setPubArt(opt.kind);
                        }}
                        className={`flex items-center gap-2 p-2 rounded-xl border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#E8EFE3] border-[#91A982]'
                            : 'bg-[#FAFAF6] border-[#E8EFE3]'
                        }`}
                      >
                        <FoodArt
                          kind={opt.kind}
                          className="w-9 h-9 shrink-0"
                          rounded="rounded-lg"
                        />
                        <span className="text-[12px] font-semibold text-[#42483F]">
                          {opt.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 免费公开 vs 收费学习 */}
            <div className="bg-[#FAFAF6] rounded-[16px] p-3.5 border border-[#E8EFE3] space-y-2.5">
              <div className="text-[12.5px] font-bold text-[#42483F]">学习开放方式</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPubIsPaid(false)}
                  className={`py-2 rounded-xl text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    !pubIsPaid
                      ? 'bg-[#91A982] text-white'
                      : 'bg-white border border-[#E8EFE3] text-[#687063]'
                  }`}
                >
                  {!pubIsPaid && <Check className="w-3.5 h-3.5" />}
                  <span>免费公开</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPubIsPaid(true)}
                  className={`py-2 rounded-xl text-[12px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                    pubIsPaid
                      ? 'bg-[#E99A68] text-[#42483F]'
                      : 'bg-white border border-[#E8EFE3] text-[#687063]'
                  }`}
                >
                  {pubIsPaid && <Check className="w-3.5 h-3.5" />}
                  <span>收费私房</span>
                </button>
              </div>

              {pubIsPaid && (
                <div className="pt-1 flex items-center gap-2">
                  <span className="text-[13px] font-bold text-[#42483F]">定价 ¥</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0.1"
                    max="999"
                    value={pubPriceInput}
                    onChange={(e) => setPubPriceInput(e.target.value)}
                    placeholder="如 3.9"
                    className="zf-input w-28 px-3 py-1.5 text-[13px] zf-num"
                  />
                  <span className="text-[11px] text-[#8A9185]">0.1 ~ 999 元</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={publishing}
            className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[14px] font-bold shadow-[0_6px_18px_rgba(145,169,130,0.3)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            <span>{publishing ? '正在发表自创配方…' : '立即发表自创配方'}</span>
          </button>
        </form>
      </div>
    );
  }

  // 全屏子视图 2：创意配方详情页（替代半屏抽屉）
  if (activeItem) {
    const isLocked = activeItem.isPaid && !activeItem.unlocked;
    const itemIdx = Math.max(
      0,
      creatives.findIndex((c) => c.id === activeItem.id)
    );
    const heroImg =
      customCoversById[activeItem.id] ?? getCreativeCardImage(activeItem, itemIdx);
    const liked = likedIds.includes(activeItem.id);

    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title={activeItem.title}
          subtitle={`${activeItem.subCategory ?? currentCatMeta.label} · ${activeItem.author}`}
          onBack={() => setActiveItemId(null)}
          rightSlot={
            <button
              type="button"
              onClick={(e) => handleToggleLike(activeItem.id, e)}
              className={`h-9 px-2.5 rounded-full inline-flex items-center gap-1 text-[11.5px] font-semibold zf-num cursor-pointer transition-colors ${
                liked
                  ? 'bg-[#FDF0EA] text-[#E99A68]'
                  : 'bg-[#E8EFE3] text-[#5B7350]'
              }`}
              aria-label="点赞配方"
            >
              <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
              <span>{activeItem.likes + (liked ? 1 : 0)}</span>
            </button>
          }
        />

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-3 pb-28 space-y-4">
          {/* 顶部实拍封面 */}
          <div className="relative rounded-[22px] overflow-hidden border border-[#E8EFE3] bg-white shadow-[0_4px_16px_rgba(66,72,63,0.06)]">
            <img
              src={heroImg}
              alt={activeItem.title}
              className="w-full h-48 object-cover block"
            />
            <div className="absolute top-3 left-3 flex items-center gap-1.5">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 zf-num ${
                  !activeItem.isPaid
                    ? 'bg-[#91A982] text-white'
                    : activeItem.unlocked
                      ? 'bg-[#E8EFE3] text-[#5B7350]'
                      : 'bg-[#42483F]/85 text-white'
                }`}
              >
                {!activeItem.isPaid ? (
                  '免费公开配方'
                ) : activeItem.unlocked ? (
                  <>
                    <Unlock className="w-3 h-3" />
                    <span>已解锁私房配方</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    <span>私房学习 · ¥{activeItem.price?.toFixed(1)}</span>
                  </>
                )}
              </span>
              {activeItem.videoUrl && (
                <span className="px-2 py-0.5 rounded-full bg-[#E99A68] text-[#42483F] text-[10.5px] font-bold inline-flex items-center gap-1">
                  <Play className="w-3 h-3 fill-current" />
                  <span>含视频</span>
                </span>
              )}
            </div>

            <div className="p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[18.5px] font-bold text-[#42483F] leading-snug">
                  {activeItem.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[11.5px] text-[#8A9185] zf-num">
                <span>
                  {activeItem.authorAvatar} {activeItem.author}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3" />
                  {activeItem.learners} 人已学
                </span>
              </div>
              <p className="text-[12.5px] text-[#687063] leading-relaxed">
                {activeItem.summary}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {activeItem.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3]/80 text-[#5B7350] text-[11px] font-medium"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 付费锁定状态 vs 已解锁完整配方 */}
          {isLocked ? (
            <section className="bg-[#FDF0EA] rounded-[22px] p-5 border border-[#E99A68]/40 text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-full bg-white flex items-center justify-center text-[#C8643B] shadow-2xs">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-[16px] font-bold text-[#42483F]">
                  解锁完整 {activeItem.steps.length} 步私房做法
                </h3>
                <p className="text-[12px] text-[#687063] mt-1">
                  含 {activeItem.ingredients.length} 项食材与 {activeItem.steps.length} 步做法
                </p>
              </div>
              <button
                type="button"
                disabled={unlockingId === activeItem.id}
                onClick={() => void handleUnlockCreative(activeItem.id)}
                className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[14px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] zf-num cursor-pointer transition-colors disabled:opacity-60"
              >
                {unlockingId === activeItem.id
                  ? '正在解锁…'
                  : `免费体验解锁（¥${activeItem.price?.toFixed(1)}）`}
              </button>
            </section>
          ) : (
            <div className="space-y-4">
              {activeItem.isPaid && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[12px] font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>已解锁完整 {activeItem.steps.length} 步配方与双单位配比</span>
                </div>
              )}

              {/* 视频预览区（若包含视频） */}
              {activeItem.videoUrl && (
                <section className="bg-white rounded-[20px] p-3.5 border border-[#E8EFE3] space-y-2">
                  <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#42483F]">
                    <Film className="w-4 h-4 text-[#E99A68]" />
                    <span>作者实拍制作视频</span>
                  </div>
                  <video
                    src={activeItem.videoUrl}
                    controls
                    playsInline
                    className="w-full max-h-56 rounded-[14px] bg-black/90 object-contain"
                  />
                </section>
              )}

              {/* 精准双单位食材清单 + 量具参考图示 */}
              <section className="bg-[#E8EFE3]/65 rounded-[20px] p-4 border border-[#91A982]/20 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-bold text-[#42483F]">
                    食材清单（精准双标注）
                  </h3>
                  <span className="text-[11px] text-[#5B7350] zf-num">
                    共 {activeItem.ingredients.length} 项
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {activeItem.ingredients.map((ing, i) => (
                    <span
                      key={i}
                      className="bg-white rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-[#42483F] border border-[#E8EFE3]"
                    >
                      {ing}
                    </span>
                  ))}
                </div>
                <SeasoningSpoonGuideCard defaultExpanded={false} />
              </section>

              {/* 完整分步做法 */}
              <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[14px] font-bold text-[#42483F]">完整制作步骤</h3>
                  <span className="text-[11px] text-[#8A9185] zf-num">
                    共 {activeItem.steps.length} 步
                  </span>
                </div>
                <div className="space-y-2.5">
                  {activeItem.steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="flex items-start gap-3 p-3 rounded-[16px] bg-[#FAFAF6] border border-[#E8EFE3]"
                    >
                      <span className="w-6 h-6 rounded-full bg-[#91A982] text-white text-[11.5px] font-bold flex items-center justify-center shrink-0 mt-0.5 zf-num">
                        {idx + 1}
                      </span>
                      <p className="text-[12.5px] text-[#42483F] leading-relaxed">{st}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* 底部固定操作栏：进入分步语音学习/下厨指导 */}
        {!isLocked && (
          <div className="shrink-0 p-3.5 bg-[#FAFAF6]/95 border-t border-[#E8EFE3]">
            <button
              type="button"
              onClick={() => {
                if (activeItem.recipeId) {
                  const targetId = activeItem.recipeId;
                  setActiveItemId(null);
                  navigate({ name: 'recipe-learn', recipeId: targetId });
                } else {
                  const prompt = `请按步骤带我一步步制作「${activeItem.title}」，所需食材：${activeItem.ingredients.join('、')}`;
                  setActiveItemId(null);
                  navigate({ name: 'assistant', initialPrompt: prompt });
                }
              }}
              className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[14px] font-bold shadow-[0_6px_18px_rgba(145,169,130,0.3)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {activeItem.recipeId ? (
                <>
                  <BookOpen className="w-4 h-4" />
                  <span>进入沉浸式分步语音学习</span>
                </>
              ) : (
                <>
                  <ChefHat className="w-4 h-4" />
                  <span>让小厨语音带我一步步做</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
      <SubPageHeader
        title="创意厨房"
        onBack={goBack}
        rightSlot={
          <button
            type="button"
            onClick={openPublishForm}
            className="px-2.5 py-1.5 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>发表自创</span>
          </button>
        }
      />

      {/* 顶部三大分类直切 Tab 栏（无需退回首页） */}
      <div className="px-4 pt-3 pb-2 shrink-0 space-y-2.5 border-b border-[#E8EFE3]/80 bg-[#FAFAF6]">
        <div
          className="grid grid-cols-3 gap-1.5 p-1 bg-[#E8EFE3]/80 rounded-2xl"
          role="tablist"
          aria-label="创意厨房分类"
        >
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleChangeCategory(tab.id)}
                className={`py-2 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#42483F] shadow-xs'
                    : 'text-[#687063] hover:text-[#42483F]'
                }`}
              >
                <span className={active ? 'text-[#5B7350]' : 'text-[#8A9185]'}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* 搜索框 + 免费/收费筛选 */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#8A9185] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={`搜索${currentCatMeta.label}或食材...`}
              className="w-full bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-full pl-8 pr-7 py-1.5 text-[12px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none"
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8A9185] cursor-pointer"
                aria-label="清空搜索"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {[
              { id: 'all' as const, label: '全部' },
              { id: 'free' as const, label: '免费' },
              { id: 'paid' as const, label: '私房' },
            ].map((pf) => {
              const active = priceFilter === pf.id;
              return (
                <button
                  key={pf.id}
                  type="button"
                  onClick={() => setPriceFilter(pf.id)}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#91A982] text-white'
                      : 'bg-white border border-[#E8EFE3] text-[#687063]'
                  }`}
                >
                  {pf.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 细分品类横向胶囊 */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {['全部', ...currentSubCategories].map((sub) => {
            const active = subCategory === sub;
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setSubCategory(sub)}
                className={`px-3 py-1 rounded-full text-[11.5px] font-semibold shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#42483F] text-white'
                    : 'bg-[#E8EFE3]/80 text-[#5C6657] hover:bg-[#DCE7D5]'
                }`}
              >
                {sub}
              </button>
            );
          })}
        </div>
      </div>

      {/* 创意作品卡片列表 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-3 pb-24 space-y-3">
        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-[22px] p-7 border border-[#E8EFE3] text-center space-y-2">
            <div className="text-[14px] font-bold text-[#42483F]">暂未找到相关创意配方</div>
            <p className="text-[12px] text-[#8A9185]">
              换个关键词，或点击右上角「发表自创」分享你的独家灵感吧～
            </p>
          </div>
        ) : (
          filteredItems.map((item, idx) => {
            const isLocked = item.isPaid && !item.unlocked;
            const liked = likedIds.includes(item.id);
            const cover = customCoversById[item.id] ?? getCreativeCardImage(item, idx);

            return (
              <article
                key={item.id}
                onClick={() => setActiveItemId(item.id)}
                className="bg-white rounded-[20px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 shadow-[0_2px_12px_rgba(66,72,63,0.04)] flex gap-3 cursor-pointer transition-all"
              >
                <div className="relative w-[88px] h-[88px] rounded-[14px] overflow-hidden shrink-0 bg-[#E8EFE3]">
                  <img
                    src={cover}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold inline-flex items-center gap-0.5 zf-num ${
                      !item.isPaid
                        ? 'bg-[#91A982] text-white'
                        : item.unlocked
                          ? 'bg-white/95 text-[#5B7350]'
                          : 'bg-[#42483F]/85 text-white'
                    }`}
                  >
                    {!item.isPaid ? (
                      '免费'
                    ) : item.unlocked ? (
                      <>
                        <Unlock className="w-2.5 h-2.5" />
                        <span>已解锁</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-2.5 h-2.5" />
                        <span>¥{item.price?.toFixed(1)}</span>
                      </>
                    )}
                  </span>
                  {item.videoUrl && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-black/65 text-white text-[9px] inline-flex items-center gap-0.5">
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>视频</span>
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-[14.5px] font-bold text-[#42483F] line-clamp-1">
                        {item.title}
                      </h2>
                      <span className="text-[10.5px] text-[#5B7350] bg-[#E8EFE3]/80 px-2 py-0.5 rounded-full shrink-0">
                        {item.subCategory ?? currentCatMeta.shortLabel}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#687063] mt-1 line-clamp-2 leading-snug">
                      {item.summary}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1.5 mt-1.5 border-t border-[#F2F5EE] text-[11px] text-[#8A9185]">
                    <span className="truncate font-medium text-[#687063]">
                      {item.authorAvatar} {item.author}
                    </span>
                    <div className="flex items-center gap-2.5 shrink-0 zf-num">
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="w-3 h-3" />
                        {item.learners}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(item.id, e)}
                        className={`inline-flex items-center gap-0.5 cursor-pointer ${
                          liked ? 'text-[#E99A68] font-semibold' : ''
                        }`}
                      >
                        <Heart className="w-3 h-3" fill={liked ? 'currentColor' : 'none'} />
                        <span>{item.likes + (liked ? 1 : 0)}</span>
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          isLocked
                            ? 'bg-[#FDF0EA] text-[#C8643B]'
                            : 'bg-[#E8EFE3] text-[#5B7350]'
                        }`}
                      >
                        {isLocked ? '去解锁' : '看做法'}
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};

export default CreativePage;
