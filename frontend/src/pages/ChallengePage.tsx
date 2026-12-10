import React, { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Crown,
  Heart,
  PenSquare,
  Plus,
  Star,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import { PublishPostModal, type ChallengePublishContext } from '../components/social/PublishPostModal';
import { PostDetailModal } from '../components/social/PostDetailModal';
import type { FoodArtKind } from '../types';

type ChallengeFilter = 'all' | 'official' | 'user' | 'joined';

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
    addChallenge,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    goBack,
    showToast,
  } = useApp();

  const [filter, setFilter] = useState<ChallengeFilter>('all');
  const [expandedIds, setExpandedIds] = useState<string[]>(['ch-autumn']);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [publishChallengeCtx, setPublishChallengeCtx] = useState<ChallengePublishContext | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [selectedArt, setSelectedArt] = useState<FoodArtKind>('chestnut-chicken');
  const [prizes, setPrizes] = useState<string[]>([
    '一等奖：掌饭定制不粘小奶锅',
    '二等奖：创意厨房量勺礼盒',
  ]);

  const filteredList = useMemo(() => {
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

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePrizeChange = (idx: number, val: string) => {
    setPrizes((prev) => prev.map((p, i) => (i === idx ? val : p)));
  };

  const handleAddPrizeRow = () => {
    const labels = ['一等奖', '二等奖', '三等奖', '幸运奖', '参与奖'];
    const prefix = labels[prizes.length] ?? `奖项 ${prizes.length + 1}`;
    setPrizes((prev) => [...prev, `${prefix}：`]);
  };

  const handleRemovePrizeRow = (idx: number) => {
    if (prizes.length <= 1) return;
    setPrizes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('请先填写挑战标题', 'warning');
      return;
    }
    const cleanPrizes = prizes.map((p) => p.trim()).filter(Boolean);
    addChallenge({
      title: cleanTitle,
      subtitle: subtitle.trim() || '全新美食挑战，欢迎同好一起参与',
      description:
        description.trim() ||
        '分享你做这道美味的过程与感受，零压力不攀比，只要认真吃饭就值得记录。',
      rules:
        rules.trim() ||
        '1. 制作符合主题的料理；2. 拍照或在食谱页完成打卡分享。',
      prizes: cleanPrizes.length > 0 ? cleanPrizes : ['一等奖：掌饭荣誉小厨称号'],
      art: selectedArt,
    });
    setTitle('');
    setSubtitle('');
    setDescription('');
    setRules('');
    setPrizes(['一等奖：掌饭定制不粘小奶锅', '二等奖：创意厨房量勺礼盒']);
    setFilter('all');
    setShowCreateModal(false);
  };

  const joinedCount = challenges.filter((c) => c.joined).length;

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
            <h1 className="zf-display text-[17px] font-bold" style={{ color: 'var(--text-primary)' }}>
              美食挑战广场
            </h1>
            <p className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
              已参加 {joinedCount} 项挑战 · 记录每一次下厨成就
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="zf-btn-primary px-3 py-1.5 text-[12px] flex items-center gap-1 cursor-pointer"
        >
          <Plus size={14} strokeWidth={2.5} />
          发起挑战
        </button>
      </header>

      {/* 筛选分类条 */}
      <div className="px-4 pt-3 pb-2 shrink-0 flex items-center gap-2 overflow-x-auto no-scrollbar">
        {[
          { id: 'all' as const, label: `全部 ${challenges.length}` },
          {
            id: 'official' as const,
            label: `官方大赛 ${challenges.filter((c) => c.isOfficial).length}`,
          },
          {
            id: 'user' as const,
            label: `热门用户 ${challenges.filter((c) => !c.isOfficial).length}`,
          },
          { id: 'joined' as const, label: `我参加的 ${joinedCount}` },
        ].map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-[11.5px] font-semibold shrink-0 zf-num cursor-pointer ${
                active ? 'zf-chip-active' : 'zf-chip'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 挑战列表 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 py-2 pb-20 space-y-3.5">
        {filteredList.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-2">
            <Trophy size={26} strokeWidth={1.5} className="mx-auto" style={{ color: 'var(--text-muted)' }} />
            <div className="text-[14px] font-bold" style={{ color: 'var(--text-primary)' }}>
              暂无符合条件的挑战
            </div>
            <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
              点击右上角「发起挑战」，创建一个专属厨房主题赛。
            </p>
          </div>
        ) : (
          filteredList.map((ch) => {
            const expanded = expandedIds.includes(ch.id);
            const liked = isLiked('challenges', ch.id);
            const favorited = isFavorited('challenges', ch.id);
            const displayLikes = ch.likes + (liked ? 1 : 0);
            const rankedPosts = posts
              .filter((p) => p.challengeId === ch.id)
              .sort((a, b) => b.likes - a.likes);
            const myEntryCount = rankedPosts.filter((p) => p.isMine).length;

            return (
              <article key={ch.id} className="zf-card overflow-hidden animate-zf-pop">
                {/* 封面头区 */}
                <div className="relative border-b" style={{ borderColor: 'var(--border)' }}>
                  <FoodArt kind={ch.art} className="w-full h-32" rounded="rounded-none" showSteam />
                  <div className="absolute top-2.5 left-3 flex items-center gap-1.5">
                    <span
                      className="px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: ch.isOfficial ? 'var(--brand)' : 'var(--surface-contrast)',
                        color: ch.isOfficial ? 'var(--text-on-brand, #FFFFFF)' : 'var(--surface-contrast-text)',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      {ch.isOfficial ? '官方赛事' : ch.tag}
                    </span>
                    <span
                      className="px-2 py-0.5 text-[10px] font-semibold border zf-num"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border)',
                        color: 'var(--text-primary)',
                        borderRadius: 'var(--r-chip)',
                      }}
                    >
                      {ch.endDate}
                    </span>
                  </div>

                  {/* 收藏小按钮 */}
                  <button
                    type="button"
                    onClick={() => toggleFavorite('challenges', ch.id)}
                    className="absolute top-2.5 right-3 w-8 h-8 flex items-center justify-center border cursor-pointer"
                    style={{
                      backgroundColor: favorited ? 'var(--accent)' : 'var(--bg-card)',
                      borderColor: favorited ? 'var(--accent)' : 'var(--border-strong)',
                      color: favorited ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-secondary)',
                      borderRadius: 'var(--r-btn)',
                    }}
                    aria-label="收藏挑战"
                  >
                    <Star size={14} fill={favorited ? 'currentColor' : 'none'} />
                  </button>
                </div>

                {/* 内容主体 */}
                <div className="p-4 space-y-3">
                  <div>
                    <h2 className="zf-display text-[17px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {ch.title}
                    </h2>
                    <div className="text-[11px] mt-1 flex items-center gap-1.5" style={{ color: 'var(--brand-strong)' }}>
                      <span className="font-semibold">{ch.author}</span>
                      <span style={{ color: 'var(--border-strong)' }}>·</span>
                      <span style={{ color: 'var(--text-muted)' }}>{ch.subtitle}</span>
                    </div>
                  </div>

                  <p className="text-[12px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {ch.description}
                  </p>

                  {/* 参赛作品点赞排行榜 */}
                  <div
                    className="p-3 border space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-page)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <Crown size={13} style={{ color: 'var(--accent)' }} />
                        参赛作品点赞排行
                      </span>
                      <span className="text-[10.5px] zf-num" style={{ color: 'var(--text-muted)' }}>
                        共 {rankedPosts.length} 篇参赛帖 · 按点赞量排名
                      </span>
                    </div>

                    {rankedPosts.length === 0 ? (
                      <div className="text-[11.5px] py-2 text-center" style={{ color: 'var(--text-muted)' }}>
                        暂无参赛作品，点击下方「发帖参赛」抢占榜首！
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {rankedPosts.slice(0, 3).map((post, idx) => {
                          const postLiked = isLiked('notes', post.id);
                          const isTopTwo = idx < 2;
                          return (
                            <div
                              key={post.id}
                              onClick={() => setSelectedPostId(post.id)}
                              className="flex items-center gap-2.5 p-2 border cursor-pointer transition-colors"
                              style={{
                                backgroundColor: 'var(--bg-card)',
                                borderColor: post.isMine ? 'var(--brand)' : 'var(--border)',
                                borderRadius: 'var(--r-chip)',
                              }}
                            >
                              <span
                                className="w-5 h-5 flex items-center justify-center text-[10.5px] font-bold shrink-0 zf-num"
                                style={{
                                  backgroundColor:
                                    idx === 0 ? 'var(--brand)' : idx === 1 ? 'var(--accent)' : 'var(--bg-soft)',
                                  color: isTopTwo ? 'var(--text-on-brand, #FFFFFF)' : 'var(--text-primary)',
                                  border: isTopTwo ? 'none' : '1px solid var(--border-strong)',
                                  borderRadius: 'var(--r-chip)',
                                }}
                              >
                                {idx + 1}
                              </span>
                              {post.imageUrl ? (
                                <img
                                  src={post.imageUrl}
                                  alt={post.title}
                                  className="w-9 h-9 object-cover shrink-0 border"
                                  style={{ borderColor: 'var(--border)', borderRadius: 'var(--r-chip)' }}
                                />
                              ) : (
                                <FoodArt kind={post.art} className="w-9 h-9 shrink-0" rounded="rounded-[var(--r-chip)]" />
                              )}
                              <div className="flex-1 min-w-0">
                                <div className="text-[12px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {post.title}
                                </div>
                                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                                  {post.authorAvatar} {post.author}
                                  {post.isMine && '（我）'}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleLike('notes', post.id);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold flex items-center gap-1 shrink-0 zf-num border cursor-pointer"
                                style={{
                                  backgroundColor: postLiked ? 'var(--danger-soft)' : 'var(--bg-soft)',
                                  borderColor: postLiked ? 'var(--danger)' : 'var(--border)',
                                  color: postLiked ? 'var(--danger)' : 'var(--text-secondary)',
                                  borderRadius: 'var(--r-chip)',
                                }}
                              >
                                <Heart size={11} fill={postLiked ? 'currentColor' : 'none'} />
                                {post.likes}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 规则与奖品细线折叠区 */}
                  <div
                    className="overflow-hidden border"
                    style={{
                      backgroundColor: 'var(--bg-soft)',
                      borderColor: 'var(--border)',
                      borderRadius: 'var(--r-btn)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpand(ch.id)}
                      className="w-full px-3 py-2 flex items-center justify-between text-[11.5px] font-semibold cursor-pointer"
                      style={{ color: 'var(--brand-strong)' }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Award size={13} /> 参赛方式与奖品清单（{ch.prizes.length} 项）
                      </span>
                      {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    {expanded && (
                      <div
                        className="px-3 pb-3 pt-2 space-y-2.5 border-t text-[12px]"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <div>
                          <div className="zf-eyebrow mb-0.5">RULES</div>
                          <p className="leading-relaxed text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                            {ch.rules}（通过下方「发帖参赛」通道发布作品即参赛成功，最终按参赛帖子点赞量排名颁奖）
                          </p>
                        </div>
                        <div>
                          <div className="zf-eyebrow mb-1">PRIZES</div>
                          <div className="space-y-1">
                            {ch.prizes.map((prize, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-2 px-2.5 py-1.5 border text-[11.5px] font-medium"
                                style={{
                                  backgroundColor: 'var(--bg-card)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--text-primary)',
                                  borderRadius: 'var(--r-chip)',
                                }}
                              >
                                <span className="zf-num text-[10px] font-bold" style={{ color: 'var(--brand)' }}>
                                  0{idx + 1}
                                </span>
                                <span>{prize}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 底部互动栏 */}
                  <div className="pt-2 border-t flex items-center justify-between gap-2" style={{ borderColor: 'var(--border)' }}>
                    <div className="flex items-center gap-3.5 text-[12px] zf-num" style={{ color: 'var(--text-secondary)' }}>
                      <span className="flex items-center gap-1">
                        <Users size={13} style={{ color: 'var(--brand)' }} />
                        {ch.participants.toLocaleString()} 人参与
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleLike('challenges', ch.id)}
                        className="flex items-center gap-1 cursor-pointer"
                        style={{ color: liked ? 'var(--danger)' : 'var(--text-secondary)' }}
                      >
                        <Heart size={13} fill={liked ? 'currentColor' : 'none'} />
                        {displayLikes.toLocaleString()}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setPublishChallengeCtx({ id: ch.id, title: ch.title, tag: ch.tag })
                      }
                      className={`px-3.5 py-1.5 text-[12px] flex items-center gap-1.5 cursor-pointer ${
                        ch.joined && myEntryCount > 0 ? '' : 'zf-btn-primary'
                      }`}
                      style={
                        ch.joined && myEntryCount > 0
                          ? {
                              backgroundColor: 'var(--success-soft)',
                              color: 'var(--success)',
                              border: 'var(--border-w) solid var(--success)',
                              borderRadius: 'var(--r-btn)',
                              fontWeight: 600,
                            }
                          : undefined
                      }
                    >
                      {ch.joined && myEntryCount > 0 ? (
                        <>
                          <Check size={13} strokeWidth={2.5} />
                          已发帖参赛 · 再发一条
                        </>
                      ) : (
                        <>
                          <PenSquare size={13} />
                          发帖参加大赛
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* 参赛发帖弹窗（通过该通道发帖自动参赛并计入点赞排行） */}
      <PublishPostModal
        open={Boolean(publishChallengeCtx)}
        onClose={() => setPublishChallengeCtx(null)}
        challengeContext={publishChallengeCtx}
      />

      {/* 参赛作品详情弹窗 */}
      <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />

      {/* 发起挑战表单抽屉 */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4 animate-zf-fade"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="zf-modal w-full max-w-[400px] max-h-[86vh] flex flex-col overflow-hidden animate-zf-pop"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-5 py-4 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: 'var(--border)' }}
            >
              <div>
                <div className="zf-eyebrow">NEW CHALLENGE</div>
                <h2 className="zf-display text-[17px] font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  发起新美食挑战
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="zf-btn-secondary w-8 h-8 flex items-center justify-center cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <form
              onSubmit={handleCreateSubmit}
              className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-5 space-y-3.5"
            >
              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  挑战标题 *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：10 分钟快手早餐大比拼"
                  maxLength={28}
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  副标题 / 标语
                </label>
                <input
                  type="text"
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="例如：早起 10 分钟也能吃出仪式感"
                  maxLength={36}
                  className="zf-input w-full px-3 py-2 text-[13px]"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  选择封面静物
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {ART_CHOICES.map((c) => {
                    const active = selectedArt === c.kind;
                    return (
                      <button
                        key={c.kind}
                        type="button"
                        onClick={() => setSelectedArt(c.kind)}
                        className="p-1.5 border text-center transition-colors cursor-pointer"
                        style={{
                          backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-input)',
                          borderColor: active ? 'var(--brand)' : 'var(--border)',
                          borderRadius: 'var(--r-btn)',
                        }}
                      >
                        <FoodArt kind={c.kind} className="w-full h-11" rounded="rounded-[var(--r-chip)]" />
                        <div
                          className="text-[10px] font-semibold mt-1"
                          style={{ color: active ? 'var(--brand-strong)' : 'var(--text-secondary)' }}
                        >
                          {c.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  挑战简介
                </label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                  placeholder="介绍这次挑战的趣味玩法与氛围..."
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  参与规则
                </label>
                <textarea
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  rows={2}
                  placeholder="例如：1. 用现有食材完成一道菜；2. 拍照打卡即可参与评奖"
                  className="zf-input w-full px-3 py-2 text-[13px] resize-none"
                />
              </div>

              {/* 动态奖项列表 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    奖品设置
                  </label>
                  <button
                    type="button"
                    onClick={handleAddPrizeRow}
                    className="zf-chip px-2 py-0.5 text-[11px] font-semibold cursor-pointer"
                    style={{ color: 'var(--brand-strong)' }}
                  >
                    <Plus size={11} /> 添加奖项
                  </button>
                </div>

                <div className="space-y-2">
                  {prizes.map((prize, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={prize}
                        onChange={(e) => handlePrizeChange(idx, e.target.value)}
                        placeholder={`输入第 ${idx + 1} 项奖品`}
                        className="zf-input flex-1 px-3 py-2 text-[12px]"
                      />
                      {prizes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemovePrizeRow(idx)}
                          className="w-8 h-8 flex items-center justify-center shrink-0 border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--danger-soft)',
                            borderColor: 'var(--danger)',
                            color: 'var(--danger)',
                            borderRadius: 'var(--r-btn)',
                          }}
                          aria-label="删除奖项"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="zf-btn-primary w-full h-11 text-[14px] mt-2 cursor-pointer"
              >
                立即发布挑战
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ChallengePage;
