import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Camera,
  Check,
  ChefHat,
  ChevronRight,
  Clock,
  Crown,
  Flame,
  Heart,
  ImagePlus,
  PenSquare,
  Plus,
  Send,
  Star,
  Target,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MOOD_OPTIONS } from '../data/mockData';
import { FoodArt } from '../components/FoodArt';
import { SubPageHeader } from '../components/common/SubPageHeader';
import {
  MoodBadge,
  MoodFaceIcon,
  TomatoIllustration,
  getMoodVisualMeta,
} from '../components/common/MoodFaceIcon';
import {
  PublishPostModal,
  type ChallengePublishContext,
} from '../components/social/PublishPostModal';
import { PostDetailModal } from '../components/social/PostDetailModal';
import { readAndCompressImage } from '../utils/imageUpload';
import type { Challenge, FoodArtKind, MoodType } from '../types';

type PageSection = 'daily' | 'contests';
type ChallengeFilter = 'all' | 'official' | 'user' | 'joined';

interface PrizeRow {
  id: string;
  text: string;
}

let prizeRowSeq = 0;
function makePrizeRow(text: string): PrizeRow {
  prizeRowSeq += 1;
  return { id: `prize-${prizeRowSeq}`, text };
}

const ART_CHOICES: Array<{ kind: FoodArtKind; label: string }> = [
  { kind: 'chestnut-chicken', label: '板栗炖锅' },
  { kind: 'tomato-egg', label: '家常小炒' },
  { kind: 'chicken-grain-bowl', label: '轻食便当' },
  { kind: 'caramel-pudding', label: '治愈甜品' },
  { kind: 'osmanthus-latte', label: '秋日饮品' },
  { kind: 'tomato-beef-soup', label: '暖心热汤' },
];

export const ChallengePage: React.FC = () => {
  const {
    challenges,
    posts,
    recipes,
    checkIns,
    selectedMoodId,
    addCheckIn,
    addPost,
    addChallenge,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [section, setSection] = useState<PageSection>('daily');
  const [filter, setFilter] = useState<ChallengeFilter>('all');
  const [activeContestId, setActiveContestId] = useState<string | null>(null);
  const [showCreatePage, setShowCreatePage] = useState(false);

  const [publishChallengeCtx, setPublishChallengeCtx] =
    useState<ChallengePublishContext | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  // 今日挑战打卡表单状态
  const tomatoRecipes = useMemo(() => {
    const matched = recipes.filter(
      (r) =>
        r.name.includes('番茄') ||
        r.name.includes('西红柿') ||
        r.ingredients.some((ing) => ing.name.includes('番茄') || ing.name.includes('西红柿'))
    );
    return matched.length > 0 ? matched.slice(0, 3) : recipes.slice(0, 3);
  }, [recipes]);

  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    () => tomatoRecipes[0]?.id ?? 'r-tomato-egg'
  );
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInImageUrl, setCheckInImageUrl] = useState('');
  const [checkInUploading, setCheckInUploading] = useState(false);
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkInMoodId, setCheckInMoodId] = useState<MoodType>(selectedMoodId);
  const [syncToContest, setSyncToContest] = useState(false);
  // 记录当前打卡草稿是否已成功写入 addCheckIn，防止同步发动态失败后重试重复打卡
  const [checkInSavedForDraft, setCheckInSavedForDraft] = useState(false);
  const checkInSavedForDraftRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);

  const resetCheckInSaved = () => {
    checkInSavedForDraftRef.current = false;
    setCheckInSavedForDraft(false);
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // 同步全局选中心情作为默认打卡心情
  useEffect(() => {
    setCheckInMoodId(selectedMoodId);
  }, [selectedMoodId]);

  // 发起新大赛表单状态
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [selectedArt, setSelectedArt] = useState<FoodArtKind>('chestnut-chicken');
  const [prizes, setPrizes] = useState<PrizeRow[]>(() => [
    makePrizeRow('一等奖：掌饭定制不粘小奶锅'),
    makePrizeRow('二等奖：创意厨房量勺礼盒'),
  ]);
  const [creatingContest, setCreatingContest] = useState(false);

  const activeContest: Challenge | null = useMemo(
    () => (activeContestId ? challenges.find((c) => c.id === activeContestId) ?? null : null),
    [activeContestId, challenges]
  );

  const primaryOfficialContest = useMemo(
    () => challenges.find((c) => c.isOfficial) ?? challenges[0] ?? null,
    [challenges]
  );

  const filteredContests = useMemo(() => {
    switch (filter) {
      case 'official':
        return challenges.filter((c) => c.isOfficial);
      case 'user':
        return challenges.filter((c) => !c.isOfficial);
      case 'joined':
        return challenges.filter((c) => c.joined);
      default:
        return challenges;
    }
  }, [challenges, filter]);

  const todayLabel = useMemo(
    () =>
      new Date().toLocaleDateString('zh-CN', {
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      }),
    []
  );

  const selectedRecipe = useMemo(
    () =>
      tomatoRecipes.find((r) => r.id === selectedRecipeId) ??
      recipes.find((r) => r.id === selectedRecipeId) ??
      tomatoRecipes[0],
    [recipes, selectedRecipeId, tomatoRecipes]
  );

  const handlePickCheckInPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCheckInUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 840, 0.78);
      setCheckInImageUrl(dataUrl);
      resetCheckInSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '图片读取失败，请重试', 'warning');
    } finally {
      setCheckInUploading(false);
    }
  };

  const handleSubmitCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkInSubmitting || checkInUploading) return;
    const targetRecipe = selectedRecipe ?? recipes[0];
    if (!targetRecipe) return;

    const moodMeta =
      MOOD_OPTIONS.find((m) => m.id === checkInMoodId) ?? MOOD_OPTIONS[0];
    const cleanNote =
      checkInNote.trim() ||
      `完成了今日番茄料理挑战「${targetRecipe.name}」，酸甜开胃超有成就感！`;

    setCheckInSubmitting(true);
    try {
      const alreadySaved = checkInSavedForDraftRef.current;
      if (!alreadySaved) {
        await addCheckIn({
          recipeId: targetRecipe.id,
          recipeName: targetRecipe.name,
          art: targetRecipe.art,
          imageUrl: checkInImageUrl || undefined,
          note: cleanNote,
          moodEmoji: moodMeta.emoji,
          moodId: moodMeta.id,
          moodLabel: moodMeta.label,
        });
        checkInSavedForDraftRef.current = true;
        if (mountedRef.current) {
          setCheckInSavedForDraft(true);
        }
      }

      if (syncToContest) {
        const contestTag = primaryOfficialContest
          ? `#${primaryOfficialContest.title.replace(/\s+/g, '')}`
          : '#今日挑战打卡';
        try {
          await addPost({
            title: `今日挑战打卡：${targetRecipe.name}`,
            content: cleanNote,
            tags: [contestTag, '#美食大赛参赛', `#心情${moodMeta.label}`],
            art: targetRecipe.art,
            imageUrl: checkInImageUrl || undefined,
            recipeId: targetRecipe.id,
            challengeId: primaryOfficialContest?.id,
          });
        } catch {
          if (mountedRef.current) {
            showToast('打卡已保存，但参赛动态发布失败，再点一次将仅补发动态', 'warning');
          }
          return;
        }
      } else if (alreadySaved && mountedRef.current) {
        showToast('本次打卡已保存，已跳过重复提交', 'info');
      }

      if (!mountedRef.current) return;
      setCheckInNote('');
      setCheckInImageUrl('');
      setSyncToContest(false);
      resetCheckInSaved();
    } catch {
      // 失败时保留用户输入与配图，由 AppContext 提示错误
    } finally {
      if (mountedRef.current) {
        setCheckInSubmitting(false);
      }
    }
  };

  const handlePrizeChange = (id: string, val: string) => {
    setPrizes((prev) => prev.map((p) => (p.id === id ? { ...p, text: val } : p)));
  };

  const handleAddPrizeRow = () => {
    setPrizes((prev) => {
      const labels = ['一等奖', '二等奖', '三等奖', '幸运奖', '参与奖'];
      const prefix = labels[prev.length] ?? `奖项 ${prev.length + 1}`;
      return [...prev, makePrizeRow(`${prefix}：`)];
    });
  };

  const handleRemovePrizeRow = (id: string) => {
    setPrizes((prev) => (prev.length <= 1 ? prev : prev.filter((p) => p.id !== id)));
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (creatingContest) return;
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('请先填写大赛标题', 'warning');
      return;
    }
    const cleanPrizes = prizes.map((p) => p.text.trim()).filter(Boolean);
    setCreatingContest(true);
    try {
      await addChallenge({
        title: cleanTitle,
        subtitle: subtitle.trim() || '全新美食挑战，欢迎同好一起参与',
        description:
          description.trim() ||
          '分享你做这道美味的过程与感受，零压力不攀比，只要认真吃饭就值得记录。',
        rules:
          rules.trim() ||
          '1. 制作符合主题的料理；2. 拍照发作品即可参与排名与互动。',
        prizes: cleanPrizes.length > 0 ? cleanPrizes : ['一等奖：掌饭荣誉小厨称号'],
        art: selectedArt,
      });
      if (!mountedRef.current) return;
      setTitle('');
      setSubtitle('');
      setDescription('');
      setRules('');
      setPrizes([
        makePrizeRow('一等奖：掌饭定制不粘小奶锅'),
        makePrizeRow('二等奖：创意厨房量勺礼盒'),
      ]);
      setFilter('all');
      setSection('contests');
      setShowCreatePage(false);
    } catch {
      // 失败时保留用户输入与当前页面，由 AppContext 提示错误
    } finally {
      if (mountedRef.current) {
        setCreatingContest(false);
      }
    }
  };

  const joinedCount = challenges.filter((c) => c.joined).length;

  // 全屏子视图 1：发起新美食大赛
  if (showCreatePage) {
    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title="发起新美食大赛"
          subtitle="创建一个专属厨房主题赛"
          onBack={() => setShowCreatePage(false)}
        />
        <form
          onSubmit={handleCreateSubmit}
          className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-4 pb-24 space-y-4"
        >
          <div className="bg-white rounded-[22px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                大赛标题 *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：10 分钟快手早餐大比拼"
                maxLength={28}
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                副标题 / 标语
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="例如：早起 10 分钟也能吃出仪式感"
                maxLength={36}
                className="zf-input w-full px-3.5 py-2.5 text-[13px]"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                选择封面氛围
              </label>
              <div className="grid grid-cols-3 gap-2">
                {ART_CHOICES.map((c) => {
                  const active = selectedArt === c.kind;
                  return (
                    <button
                      key={c.kind}
                      type="button"
                      onClick={() => setSelectedArt(c.kind)}
                      className={`p-1.5 rounded-[14px] border text-center transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#E8EFE3] border-[#91A982]'
                          : 'bg-[#FAFAF6] border-[#E8EFE3]'
                      }`}
                    >
                      <FoodArt kind={c.kind} className="w-full h-12" rounded="rounded-[10px]" />
                      <div
                        className={`text-[11px] font-semibold mt-1 ${
                          active ? 'text-[#42483F]' : 'text-[#687063]'
                        }`}
                      >
                        {c.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                活动简介
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                placeholder="介绍这次挑战的趣味玩法与氛围..."
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                参赛规则
              </label>
              <textarea
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                rows={2}
                placeholder="例如：1. 用现有食材完成一道菜；2. 发帖晒图即可参与排名"
                className="zf-input w-full px-3.5 py-2.5 text-[13px] resize-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[12.5px] font-bold text-[#42483F]">奖品设置</label>
                <button
                  type="button"
                  onClick={handleAddPrizeRow}
                  className="px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> 添加奖项
                </button>
              </div>
              <div className="space-y-2">
                {prizes.map((prize, idx) => (
                  <div key={prize.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={prize.text}
                      onChange={(e) => handlePrizeChange(prize.id, e.target.value)}
                      placeholder={`输入第 ${idx + 1} 项奖品`}
                      className="zf-input flex-1 px-3 py-2 text-[12.5px]"
                    />
                    {prizes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemovePrizeRow(prize.id)}
                        className="w-8 h-8 rounded-xl bg-[#FDF0EA] text-[#C8643B] flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="删除奖项"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingContest}
            className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] disabled:opacity-55 text-white text-[14px] font-bold shadow-[0_6px_18px_rgba(145,169,130,0.3)] cursor-pointer transition-colors"
          >
            {creatingContest ? '正在发布大赛…' : '立即发布大赛'}
          </button>
        </form>
      </div>
    );
  }

  // 全屏子视图 2：单个美食大赛详情页（非半屏抽屉）
  if (activeContest) {
    const liked = isLiked('challenges', activeContest.id);
    const favorited = isFavorited('challenges', activeContest.id);
    const displayLikes = activeContest.likes;
    const rankedPosts = posts
      .filter((p) => p.challengeId === activeContest.id)
      .sort((a, b) => b.likes - a.likes);
    const myEntryCount = rankedPosts.filter((p) => p.isMine).length;

    return (
      <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
        <SubPageHeader
          title={activeContest.title}
          subtitle={activeContest.isOfficial ? '官方美食大赛' : `厨友发起 · ${activeContest.author}`}
          onBack={() => setActiveContestId(null)}
          rightSlot={
            <button
              type="button"
              onClick={() => void toggleFavorite('challenges', activeContest.id).catch(() => {})}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                favorited
                  ? 'bg-[#FDF0EA] text-[#E99A68]'
                  : 'bg-[#E8EFE3] text-[#5B7350]'
              }`}
              aria-label="收藏大赛"
            >
              <Star className="w-4 h-4" fill={favorited ? 'currentColor' : 'none'} />
            </button>
          }
        />

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-3 pb-28 space-y-4">
          {/* 封面主卡 */}
          <section className="bg-white rounded-[22px] overflow-hidden border border-[#E8EFE3] shadow-[0_3px_14px_rgba(66,72,63,0.05)]">
            <div className="relative h-44 bg-[#EED9C0]">
              {activeContest.isOfficial ? (
                <img
                  src="/assets/chef/autumn_food_contest_banner_1796654603146.jpg"
                  alt={activeContest.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <FoodArt
                  kind={activeContest.art}
                  className="w-full h-full"
                  rounded="rounded-none"
                  showSteam
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#262B24]/70 via-transparent to-transparent" />
              <div className="absolute top-3 left-3 flex items-center gap-1.5">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    activeContest.isOfficial
                      ? 'bg-[#E99A68] text-[#42483F]'
                      : 'bg-white/95 text-[#5B7350]'
                  }`}
                >
                  {activeContest.isOfficial ? '官方赛事' : activeContest.tag}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#42483F]/65 text-white text-[10.5px] zf-num">
                  {activeContest.endDate}
                </span>
              </div>
              <div className="absolute bottom-3 left-3.5 right-3.5 text-white">
                <h2 className="text-[19px] font-bold leading-snug">{activeContest.title}</h2>
                <p className="text-[12px] text-white/90 mt-0.5">{activeContest.subtitle}</p>
              </div>
            </div>

            <div className="p-4 space-y-3.5">
              <div className="flex items-center justify-between text-[12px] text-[#687063] zf-num">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Users className="w-4 h-4 text-[#91A982]" />
                  {activeContest.participants.toLocaleString()} 人参与
                </span>
                <button
                  type="button"
                  onClick={() => void toggleLike('challenges', activeContest.id).catch(() => {})}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    liked
                      ? 'bg-[#FDF0EA] text-[#E99A68] font-semibold'
                      : 'bg-[#FAFAF6] text-[#687063]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                  <span>{displayLikes.toLocaleString()}</span>
                </button>
              </div>

              <div className="bg-[#FAFAF6] rounded-[16px] p-3 border border-[#E8EFE3] space-y-1.5">
                <div className="text-[12.5px] font-bold text-[#42483F]">活动简介与规则</div>
                <p className="text-[12px] text-[#687063] leading-relaxed">
                  {activeContest.description}
                </p>
                <p className="text-[12px] text-[#5B7350] leading-relaxed pt-1 border-t border-[#E8EFE3]">
                  {activeContest.rules}
                </p>
              </div>

              <div className="bg-[#E8EFE3]/60 rounded-[16px] p-3 space-y-1.5">
                <div className="text-[12.5px] font-bold text-[#42483F] flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#E99A68]" />
                  <span>赛事奖品清单</span>
                </div>
                {activeContest.prizes.map((prize, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 bg-white rounded-xl px-3 py-1.5 text-[12px] text-[#42483F]"
                  >
                    <span className="text-[11px] font-bold text-[#5B7350] zf-num">
                      0{idx + 1}
                    </span>
                    <span>{prize}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 参赛作品排行榜 */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[15px] font-bold text-[#42483F] flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#E99A68]" />
                <span>参赛作品点赞排行（{rankedPosts.length}）</span>
              </h3>
            </div>

            {rankedPosts.length === 0 ? (
              <div className="bg-white rounded-[20px] p-6 border border-[#E8EFE3] text-center space-y-1.5">
                <p className="text-[13px] font-semibold text-[#42483F]">
                  还没有参赛作品
                </p>
                <p className="text-[12px] text-[#8A9185]">
                  点击下方「发作品参赛」，抢占榜单第一位！
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {rankedPosts.map((post, idx) => {
                  const postLiked = isLiked('notes', post.id);
                  return (
                    <article
                      key={post.id}
                      onClick={() => setSelectedPostId(post.id)}
                      className={`bg-white rounded-[18px] p-3 border flex items-center gap-3 cursor-pointer transition-colors ${
                        post.isMine
                          ? 'border-[#91A982]'
                          : 'border-[#E8EFE3] hover:border-[#91A982]/60'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 zf-num ${
                          idx === 0
                            ? 'bg-[#E99A68] text-white'
                            : idx === 1
                              ? 'bg-[#91A982] text-white'
                              : 'bg-[#E8EFE3] text-[#5B7350]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      {post.imageUrl ? (
                        <img
                          src={post.imageUrl}
                          alt={post.title || `${post.author} 的参赛作品`}
                          className="w-12 h-12 rounded-xl object-cover shrink-0 border border-[#E8EFE3]"
                        />
                      ) : (
                        <FoodArt
                          kind={post.art}
                          className="w-12 h-12 shrink-0"
                          rounded="rounded-xl"
                        />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="text-[13.5px] font-bold text-[#42483F] truncate">
                          {post.title || `${post.author} 的参赛作品`}
                        </div>
                        <div className="text-[11px] text-[#8A9185] mt-0.5 truncate">
                          {post.authorAvatar} {post.author}
                          {post.isMine ? '（我）' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleLike('notes', post.id).catch(() => {});
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 shrink-0 zf-num cursor-pointer ${
                          postLiked
                            ? 'bg-[#FDF0EA] text-[#E99A68]'
                            : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3]'
                        }`}
                      >
                        <Heart className="w-3 h-3" fill={postLiked ? 'currentColor' : 'none'} />
                        <span>{post.likes}</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* 底部固定参赛按钮 */}
        <div className="shrink-0 p-3.5 bg-[#FAFAF6]/95 border-t border-[#E8EFE3]">
          <button
            type="button"
            onClick={() =>
              setPublishChallengeCtx({
                id: activeContest.id,
                title: activeContest.title,
                tag: activeContest.tag,
              })
            }
            className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] text-[#42483F] text-[14px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <PenSquare className="w-4 h-4" />
            <span>
              {activeContest.joined && myEntryCount > 0
                ? '已参赛 · 再发一条作品'
                : '发作品参加大赛'}
            </span>
          </button>
        </div>

        <PublishPostModal
          open={Boolean(publishChallengeCtx)}
          onClose={() => setPublishChallengeCtx(null)}
          challengeContext={publishChallengeCtx}
        />
        <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
      <SubPageHeader
        title="美食挑战与大赛"
        subtitle={
          section === 'daily'
            ? undefined
            : `共 ${challenges.length} 场 · 已参加 ${joinedCount} 项`
        }
        onBack={goBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setShowCreatePage(true)}
            className="px-2.5 py-1.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>发起大赛</span>
          </button>
        }
      />

      {/* 顶部分段切换：今日挑战 vs 美食大赛广场 */}
      <div className="px-4 pt-3 pb-2 shrink-0">
        <div
          className="grid grid-cols-2 gap-1 p-1 bg-[#E8EFE3]/80 rounded-2xl"
          role="tablist"
          aria-label="挑战板块切换"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === 'daily'}
            onClick={() => setSection('daily')}
            className={`py-2 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              section === 'daily'
                ? 'bg-white text-[#42483F] shadow-xs'
                : 'text-[#687063] hover:text-[#42483F]'
            }`}
          >
            <Target className="w-4 h-4 text-[#E99A68]" />
            <span>今日挑战打卡</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === 'contests'}
            onClick={() => setSection('contests')}
            className={`py-2 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              section === 'contests'
                ? 'bg-white text-[#42483F] shadow-xs'
                : 'text-[#687063] hover:text-[#42483F]'
            }`}
          >
            <Trophy className="w-4 h-4 text-[#91A982]" />
            <span>美食大赛广场</span>
          </button>
        </div>
      </div>

      {/* 子视图 A：精简两栏布局的「今日挑战」（一屏同显 挑战目标 + 完成打卡上传） */}
      {section === 'daily' ? (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pt-1 pb-24 space-y-3">
          {/* 精简双卡区：1) 紧凑挑战目标  2) 完成打卡上传 */}
          <div className="grid grid-cols-1 gap-3">
            {/* 卡片 1：挑战目标（紧凑一栏 + 横向食谱直达胶囊） */}
            <section
              aria-label="挑战目标"
              className="bg-white rounded-[20px] overflow-hidden border border-[#E8EFE3] shadow-[0_2px_12px_rgba(66,72,63,0.05)]"
            >
              <div className="bg-gradient-to-r from-[#F7EFE8] via-[#FAF3EC] to-[#E8EFE3]/60 px-3.5 py-2.5 border-b border-[#E8EFE3]/80 flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white shadow-2xs flex items-center justify-center shrink-0">
                  <TomatoIllustration className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10.5px] font-bold text-[#A45D41] bg-white/90 px-2 py-0.5 rounded-full">
                      挑战目标
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-[#7A8375]">
                      <Calendar className="w-3 h-3 text-[#91A982]" />
                      {todayLabel}
                    </span>
                  </div>
                  <h2 className="text-[15.5px] font-bold text-[#42483F] mt-0.5 truncate">
                    用番茄做一道家常好菜
                  </h2>
                </div>
              </div>

              {/* 横向紧凑食谱快捷条（一键直达 RecipeLearnPage，不挤占下方打卡区） */}
              <div className="px-3 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#5B7350] inline-flex items-center gap-1">
                    <ChefHat className="w-3.5 h-3.5" />
                    <span>挑一道直接学做</span>
                  </span>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {tomatoRecipes.map((recipe) => (
                    <button
                      key={recipe.id}
                      type="button"
                      onClick={() =>
                        navigate({ name: 'recipe-learn', recipeId: recipe.id })
                      }
                      className="shrink-0 bg-[#FAFAF6] hover:bg-[#E8EFE3]/65 rounded-[14px] pl-1.5 pr-2.5 py-1.5 border border-[#E8EFE3] flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <FoodArt
                        kind={recipe.art}
                        className="w-8 h-8 shrink-0"
                        rounded="rounded-[9px]"
                      />
                      <div className="text-left">
                        <div className="text-[12px] font-bold text-[#42483F] whitespace-nowrap">
                          {recipe.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#8A9185] zf-num">
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5 text-[#91A982]" />
                            {recipe.cookTime}分
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <Flame className="w-2.5 h-2.5 text-[#E99A68]" />
                            {recipe.calories}千卡
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[#91A982] shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* 卡片 2：完成打卡上传（首屏即见） */}
            <section
              aria-label="完成打卡上传"
              className="bg-white rounded-[20px] p-3.5 border border-[#E8EFE3] shadow-[0_2px_12px_rgba(66,72,63,0.05)]"
            >
              <form onSubmit={handleSubmitCheckIn} className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10.5px] font-bold text-[#5B7350] bg-[#E8EFE3] px-2 py-0.5 rounded-full">
                      完成打卡上传
                    </span>
                    <h3 className="text-[14.5px] font-bold text-[#42483F]">
                      拍照留念与此刻心情
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#8A9185] zf-num">
                    累计 {checkIns.length} 次
                  </span>
                </div>

                {/* 选择打卡菜品 */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {tomatoRecipes.map((r) => {
                    const active = selectedRecipe?.id === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setSelectedRecipeId(r.id);
                          resetCheckInSaved();
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#91A982] text-white'
                            : 'bg-[#FAFAF6] border border-[#E8EFE3] text-[#687063]'
                        }`}
                      >
                        {r.name}
                      </button>
                    );
                  })}
                </div>

                {/* 照片上传 */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11.5px] font-semibold text-[#42483F] inline-flex items-center gap-1">
                      <Camera className="w-3.5 h-3.5 text-[#91A982]" />
                      <span>上传美食照片（可选）</span>
                    </label>
                    {checkInImageUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setCheckInImageUrl('');
                          resetCheckInSaved();
                        }}
                        className="text-[11px] text-[#C8643B] inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> 移除
                      </button>
                    )}
                  </div>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePickCheckInPhoto}
                    className="hidden"
                  />
                  {checkInImageUrl ? (
                    <img
                      src={checkInImageUrl}
                      alt="打卡照片预览"
                      onClick={() => photoInputRef.current?.click()}
                      className="w-full h-32 object-cover rounded-[14px] border border-[#E8EFE3] cursor-pointer"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      disabled={checkInUploading}
                      className="w-full py-3.5 rounded-[14px] border border-dashed border-[#C7D4BF] bg-[#FAFAF6] hover:bg-[#E8EFE3]/50 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <ImagePlus className="w-4 h-4 text-[#91A982]" />
                      <span className="text-[12px] font-semibold text-[#5B7350]">
                        {checkInUploading ? '正在读取照片…' : '点击拍照或从相册上传成品照'}
                      </span>
                    </button>
                  )}
                </div>

                {/* 打卡心情选择（默认关联首页 selectedMoodId） */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[12px] font-semibold text-[#42483F]">
                      做完这顿饭的心情
                    </label>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5 bg-[#FAFAF6] rounded-[16px] p-2 border border-[#E8EFE3]">
                    {MOOD_OPTIONS.map((mood) => {
                      const active = checkInMoodId === mood.id;
                      const meta = getMoodVisualMeta(mood.id);
                      return (
                        <button
                          key={mood.id}
                          type="button"
                          onClick={() => {
                            setCheckInMoodId(mood.id);
                            resetCheckInSaved();
                          }}
                          aria-pressed={active}
                          className="flex flex-col items-center py-1 cursor-pointer"
                        >
                          <span
                            className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                              active
                                ? 'scale-105 ring-2 ring-[#91A982] ring-offset-2 ring-offset-[#FAFAF6]'
                                : 'opacity-80'
                            }`}
                            style={{ backgroundColor: meta.circleBg }}
                          >
                            <MoodFaceIcon mood={mood.id} className="w-5 h-5" />
                          </span>
                          <span
                            className={`text-[11px] mt-1 ${
                              active ? 'font-bold text-[#42483F]' : 'text-[#7A8375]'
                            }`}
                          >
                            {mood.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 下厨心得 */}
                <div>
                  <label className="block text-[12px] font-semibold text-[#42483F] mb-1">
                    味道记录 / 下厨心得
                  </label>
                  <textarea
                    value={checkInNote}
                    onChange={(e) => {
                      setCheckInNote(e.target.value);
                      resetCheckInSaved();
                    }}
                    rows={2}
                    placeholder="写一句今天的味道体验，小翻车也值得留念～"
                    className="zf-input w-full px-3.5 py-2.5 text-[12.5px] resize-none"
                  />
                </div>

                {/* 可选同步发布到美食大赛社区 */}
                <button
                  type="button"
                  onClick={() => setSyncToContest((v) => !v)}
                  className={`w-full px-3.5 py-2.5 rounded-[14px] border flex items-center justify-between text-left transition-colors cursor-pointer ${
                    syncToContest
                      ? 'bg-[#E8EFE3]/85 border-[#91A982]'
                      : 'bg-[#FAFAF6] border-[#E8EFE3]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-[#42483F]">
                      同时发作品参加美食大赛
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      syncToContest
                        ? 'bg-[#91A982] text-white'
                        : 'border-2 border-[#C7D4BF] bg-white'
                    }`}
                  >
                    {syncToContest && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={checkInSubmitting || checkInUploading}
                  className="w-full py-3 rounded-full bg-[#E99A68] hover:bg-[#DF8E5B] disabled:opacity-55 text-[#42483F] text-[14px] font-bold shadow-[0_6px_18px_rgba(233,154,104,0.3)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {checkInSubmitting
                      ? '正在提交打卡…'
                      : checkInSavedForDraft && syncToContest
                        ? '仅补发参赛动态'
                        : '提交今日打卡'}
                  </span>
                </button>
              </form>
            </section>
          </div>

          {/* 最近打卡记录 */}
          <section aria-label="最近打卡记录" className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-[14.5px] font-bold text-[#42483F]">
                我的最近打卡（{checkIns.length}）
              </h3>
              <button
                type="button"
                onClick={() => setSection('contests')}
                className="text-[11.5px] font-semibold text-[#5B7350] inline-flex items-center gap-0.5 cursor-pointer"
              >
                <span>去逛美食大赛</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {checkIns.length === 0 ? (
              <div className="bg-white rounded-[18px] p-5 border border-dashed border-[#D3DEC9] text-center text-[12px] text-[#8A9185]">
                还没有打卡记录，完成一道菜后在上方提交即可留存。
              </div>
            ) : (
              <div className="space-y-2">
                {checkIns.slice(0, 4).map((record) => (
                  <article
                    key={record.id}
                    className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex items-start gap-3"
                  >
                    {record.imageUrl ? (
                      <img
                        src={record.imageUrl}
                        alt={record.recipeName}
                        className="w-14 h-14 rounded-[12px] object-cover shrink-0 border border-[#E8EFE3]"
                      />
                    ) : (
                      <FoodArt
                        kind={record.art}
                        className="w-14 h-14 shrink-0"
                        rounded="rounded-[12px]"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13.5px] font-bold text-[#42483F] truncate">
                          {record.recipeName}
                        </span>
                        <MoodBadge
                          mood={record.moodId ?? record.moodLabel ?? 'happy'}
                          label={record.moodLabel}
                          size="xs"
                          showLabel
                        />
                      </div>
                      <p className="text-[12px] text-[#687063] mt-1 line-clamp-2 leading-snug">
                        {record.note}
                      </p>
                      <div className="text-[10.5px] text-[#8A9185] mt-1">{record.createdAt}</div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        /* 子视图 B：美食大赛广场列表 */
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-4 py-1.5 shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all' as const, label: `全部 ${challenges.length}` },
              {
                id: 'official' as const,
                label: `官方大赛 ${challenges.filter((c) => c.isOfficial).length}`,
              },
              {
                id: 'user' as const,
                label: `厨友发起 ${challenges.filter((c) => !c.isOfficial).length}`,
              },
              { id: 'joined' as const, label: `我参加的 ${joinedCount}` },
            ].map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-[11.5px] font-semibold shrink-0 zf-num cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#91A982] text-white'
                      : 'bg-white border border-[#E8EFE3] text-[#687063]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-2 pb-24 space-y-3.5">
            {filteredContests.length === 0 ? (
              <div className="bg-white rounded-[22px] p-8 border border-[#E8EFE3] text-center space-y-2">
                <Trophy className="w-7 h-7 mx-auto text-[#91A982]" />
                <div className="text-[14px] font-bold text-[#42483F]">暂无符合条件的大赛</div>
                <p className="text-[12px] text-[#8A9185]">
                  点击右上角「发起大赛」，创建一个专属厨房主题赛吧。
                </p>
              </div>
            ) : (
              filteredContests.map((ch) => {
                const liked = isLiked('challenges', ch.id);
                const favorited = isFavorited('challenges', ch.id);
                const displayLikes = ch.likes;
                const rankedPosts = posts
                  .filter((p) => p.challengeId === ch.id)
                  .sort((a, b) => b.likes - a.likes);
                const myEntryCount = rankedPosts.filter((p) => p.isMine).length;

                return (
                  <article
                    key={ch.id}
                    className="bg-white rounded-[22px] overflow-hidden border border-[#E8EFE3] shadow-[0_3px_14px_rgba(66,72,63,0.05)]"
                  >
                    <div
                      onClick={() => setActiveContestId(ch.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActiveContestId(ch.id);
                        }
                      }}
                      className="relative h-36 cursor-pointer group"
                    >
                      {ch.isOfficial ? (
                        <img
                          src="/assets/chef/autumn_food_contest_banner_1796654603146.jpg"
                          alt={ch.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      ) : (
                        <FoodArt
                          kind={ch.art}
                          className="w-full h-full"
                          rounded="rounded-none"
                          showSteam
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#262B24]/60 via-transparent to-transparent" />
                      <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                            ch.isOfficial
                              ? 'bg-[#E99A68] text-[#42483F]'
                              : 'bg-white/95 text-[#5B7350]'
                          }`}
                        >
                          {ch.isOfficial ? '官方赛事' : ch.tag}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#42483F]/60 text-white text-[10px] zf-num">
                          {ch.endDate}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleFavorite('challenges', ch.id).catch(() => {});
                        }}
                        className={`absolute top-2.5 right-3 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                          favorited
                            ? 'bg-[#E99A68] text-white'
                            : 'bg-white/90 text-[#687063]'
                        }`}
                        aria-label="收藏大赛"
                      >
                        <Star className="w-3.5 h-3.5" fill={favorited ? 'currentColor' : 'none'} />
                      </button>

                      <div className="absolute bottom-2.5 left-3 right-3 text-white">
                        <h2 className="text-[17px] font-bold leading-snug truncate">{ch.title}</h2>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-2.5">
                      <p className="text-[12px] text-[#687063] leading-relaxed line-clamp-2">
                        {ch.description}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E8EFE3]">
                        <div className="flex items-center gap-3 text-[11.5px] text-[#687063] zf-num">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3.5 h-3.5 text-[#91A982]" />
                            {ch.participants.toLocaleString()} 人
                          </span>
                          <button
                            type="button"
                            onClick={() => void toggleLike('challenges', ch.id).catch(() => {})}
                            className={`inline-flex items-center gap-1 cursor-pointer ${
                              liked ? 'text-[#E99A68] font-semibold' : ''
                            }`}
                          >
                            <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                            {displayLikes.toLocaleString()}
                          </button>
                          <span className="text-[#8A9185]">{rankedPosts.length} 作品</span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setActiveContestId(ch.id)}
                            className="px-2.5 py-1.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-[11.5px] font-semibold cursor-pointer"
                          >
                            看详情
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPublishChallengeCtx({
                                id: ch.id,
                                title: ch.title,
                                tag: ch.tag,
                              })
                            }
                            className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                              ch.joined && myEntryCount > 0
                                ? 'bg-[#91A982] text-white'
                                : 'bg-[#E99A68] text-[#42483F]'
                            }`}
                          >
                            {ch.joined && myEntryCount > 0 ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>已参赛</span>
                              </>
                            ) : (
                              <>
                                <PenSquare className="w-3.5 h-3.5" />
                                <span>发作品参赛</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      <PublishPostModal
        open={Boolean(publishChallengeCtx)}
        onClose={() => setPublishChallengeCtx(null)}
        challengeContext={publishChallengeCtx}
      />
      <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />
    </div>
  );
};

export default ChallengePage;
