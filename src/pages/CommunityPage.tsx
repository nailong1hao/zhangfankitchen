import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  CheckCheck,
  Heart,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Store,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { FoodArt } from '../components/FoodArt';
import { PublishPostModal } from '../components/social/PublishPostModal';
import { MarketModal } from '../components/social/MarketModal';
import { PostDetailModal } from '../components/social/PostDetailModal';
import type { CommunityPost, CommunityTab } from '../types';

const QUICK_TOPICS = [
  '全部',
  '#新手首秀',
  '#翻车互助',
  '#宝妈快手菜',
  '#减脂打卡',
  '#北京秋日',
];

export const CommunityPage: React.FC = () => {
  const {
    uiStyleId,
    profile,
    posts,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    cart,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    toggleFriend,
  } = useApp();

  const isModernStyle = uiStyleId === 'modern';

  const [tab, setTab] = useState<CommunityTab>('discover');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState('全部');

  const [publishOpen, setPublishOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);

  const cityLabel = profile.city || '北京';
  const cartCount = useMemo(() => cart.reduce((sum, c) => sum + c.quantity, 0), [cart]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((post) => {
      if (tab === 'follow' && !post.isFollowed && !post.isMine) return false;
      if (tab === 'local' && post.city !== cityLabel) return false;
      if (activeTopic !== '全部' && !post.tags.some((t) => t.includes(activeTopic.replace('#', '')))) {
        return false;
      }
      if (q) {
        const hay = `${post.title} ${post.content} ${post.author} ${post.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTopic, cityLabel, posts, searchQuery, tab]);

  // 双列杂志瀑布流分配
  const { leftCol, rightCol } = useMemo(() => {
    const left: CommunityPost[] = [];
    const right: CommunityPost[] = [];
    filteredPosts.forEach((post, idx) => {
      if (idx % 2 === 0) left.push(post);
      else right.push(post);
    });
    return { leftCol: left, rightCol: right };
  }, [filteredPosts]);

  const handleOpenNotifications = () => {
    setNotifOpen(true);
    if (unreadNotificationCount > 0) {
      markAllNotificationsRead();
    }
  };

  const renderPostCard = (post: CommunityPost, tallVariant: boolean) => {
    const liked = isLiked('notes', post.id);
    const fav = isFavorited('notes', post.id);

    return (
      <article
        key={post.id}
        onClick={() => setSelectedPostId(post.id)}
        className="zf-card overflow-hidden cursor-pointer flex flex-col"
      >
        {/* 贴边实拍图或静物插画封面 */}
        <div className="relative border-b" style={{ borderColor: 'var(--border)' }}>
          {post.imageUrl ? (
            <img
              src={post.imageUrl}
              alt={post.title}
              className={`${tallVariant ? 'w-full h-36' : 'w-full h-28'} object-cover block`}
            />
          ) : (
            <FoodArt
              kind={post.art}
              className={tallVariant ? 'w-full h-36' : 'w-full h-28'}
              rounded="rounded-none"
            />
          )}
          {post.encouragementBadge && (
            <span
              className="absolute top-2 left-2 px-1.5 py-0.5 text-[9.5px] font-semibold"
              style={{
                borderRadius: 'var(--r-chip)',
                backgroundColor: 'var(--bg-card)',
                color: 'var(--brand-strong)',
                border: '1px solid var(--border-strong)',
              }}
            >
              {post.encouragementBadge}
            </span>
          )}
          <button
            type="button"
            aria-label={fav ? '取消收藏动态' : '收藏动态'}
            onClick={(e) => {
              e.stopPropagation();
              toggleFavorite('notes', post.id);
            }}
            className="absolute top-2 right-2 w-6 h-6 flex items-center justify-center cursor-pointer"
            style={{
              borderRadius: 'var(--r-chip)',
              backgroundColor: 'var(--bg-card)',
              color: fav ? 'var(--brand)' : 'var(--text-muted)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Bookmark className="w-3 h-3" fill={fav ? 'currentColor' : 'none'} />
          </button>
          {tab === 'local' && (
            <span
              className="absolute bottom-2 left-2 px-1.5 py-0.5 text-[9px] font-semibold flex items-center gap-0.5"
              style={{
                borderRadius: 'var(--r-chip)',
                backgroundColor: 'var(--surface-contrast)',
                color: 'var(--surface-contrast-text)',
              }}
            >
              <MapPin className="w-2.5 h-2.5" />
              {post.city}
            </span>
          )}
        </div>

        {/* 画报卡文字内容 */}
        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
          <div>
            <h3
              className="text-[13px] font-bold leading-snug line-clamp-2 zf-display"
              style={{ color: 'var(--text-primary)' }}
            >
              {post.title}
            </h3>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {post.tags.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] px-1.5 py-0.5 font-medium"
                  style={{
                    borderRadius: 'var(--r-chip)',
                    backgroundColor: 'var(--bg-soft)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div
            className="flex items-center justify-between pt-2 border-t"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-5 h-5 flex items-center justify-center text-[10px] shrink-0"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                {post.authorAvatar}
              </span>
              <span className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                {post.author}
              </span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleLike('notes', post.id);
              }}
              aria-label="点赞鼓励"
              className="flex items-center gap-1 text-[11px] font-semibold px-1 py-0.5 cursor-pointer shrink-0 zf-num"
              style={{
                color: liked ? 'var(--danger)' : 'var(--text-muted)',
              }}
            >
              <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
              <span>{post.likes}</span>
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* 顶栏（搜索 + 关注/发现/北京 线性下划线 Tab + 市集 + 消息红点角标） */}
      <header
        className="shrink-0 pt-safe px-3.5 pb-2 border-b z-20"
        style={{
          backgroundColor: isModernStyle ? 'var(--glass-bg-strong, var(--bg-card))' : 'var(--bg-card)',
          backdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(175%)' : undefined,
          WebkitBackdropFilter: isModernStyle ? 'blur(var(--glass-blur, 18px)) saturate(175%)' : undefined,
          borderColor: 'var(--border)',
          borderBottomWidth: 'var(--border-w)',
        }}
      >
        <div className="flex items-center justify-between gap-2 h-10">
          {/* 左侧搜索按钮 */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => !v);
              if (searchOpen) setSearchQuery('');
            }}
            aria-label="搜索社区动态"
            className="w-8 h-8 flex items-center justify-center cursor-pointer shrink-0"
            style={{
              borderRadius: 'var(--r-btn)',
              backgroundColor: searchOpen ? 'var(--brand-soft)' : 'var(--bg-soft)',
              color: searchOpen ? 'var(--brand)' : 'var(--text-primary)',
              border: 'var(--border-w) solid var(--border)',
            }}
          >
            <Search className="w-[16px] h-[16px]" strokeWidth={1.9} />
          </button>

          {/* 中间线性下划线三标签：关注 / 发现 / 北京 */}
          <div className="flex items-center gap-5 h-full">
            {(
              [
                { id: 'follow', label: '关注' },
                { id: 'discover', label: '发现' },
                { id: 'local', label: cityLabel },
              ] as Array<{ id: CommunityTab; label: string }>
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className="relative h-full flex items-center text-[14.5px] zf-display transition-colors cursor-pointer"
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  {item.label}
                  {active && (
                    <span
                      className="absolute left-0 right-0 bottom-0 h-[2px]"
                      style={{ backgroundColor: 'var(--brand)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* 右侧：市集 + 好友/消息（带红点数字角标） */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMarketOpen(true)}
              aria-label="打开掌饭市集"
              className="relative w-8 h-8 flex items-center justify-center cursor-pointer"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-primary)',
                border: 'var(--border-w) solid var(--border)',
              }}
            >
              <Store className="w-[16px] h-[16px]" strokeWidth={1.9} />
              {cartCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 text-[9px] font-bold flex items-center justify-center zf-num"
                  style={{
                    backgroundColor: 'var(--brand)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-chip)',
                  }}
                >
                  {cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="好友与互动消息"
              className="relative w-8 h-8 flex items-center justify-center cursor-pointer"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: 'var(--bg-soft)',
                color: 'var(--text-primary)',
                border: 'var(--border-w) solid var(--border)',
              }}
            >
              <Bell className="w-[16px] h-[16px]" strokeWidth={1.9} />
              {unreadNotificationCount > 0 && (
                <span
                  className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 text-[9.5px] font-bold flex items-center justify-center zf-num"
                  style={{
                    backgroundColor: 'var(--danger)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: 'var(--r-chip)',
                    border: '1px solid var(--bg-card)',
                  }}
                >
                  {unreadNotificationCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 展开式搜索栏 */}
        {searchOpen && (
          <div className="mt-2.5 pb-1 flex items-center gap-2 animate-zf-pop">
            <div className="flex-1 flex items-center gap-2 px-3 py-1.5 zf-input">
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                autoFocus
                placeholder="搜菜名、话题（如 翻车、番茄、减脂）…"
                className="flex-1 bg-transparent text-[12.5px] outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* 主体滚动区 */}
      <div className="flex-1 overflow-y-auto px-3.5 pt-3 pb-24 space-y-3 no-scrollbar">
        {/* 期刊导语条（鼓励不攀比氛围） */}
        <div
          className="zf-card px-3.5 py-2.5 flex items-center justify-between gap-2"
          style={{ borderLeft: '3px solid var(--brand)' }}
        >
          <div className="min-w-0">
            <div className="zf-eyebrow">COMMUNITY JOURNAL</div>
            <div className="text-[12px] font-semibold truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
              鼓励不攀比厨房 · 记录认真完成的每一餐
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="text-[11px] font-semibold px-2.5 py-1 shrink-0 cursor-pointer zf-btn-secondary"
          >
            去发布
          </button>
        </div>

        {/* 话题筛选条 */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_TOPICS.map((topic) => {
            const active = activeTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() =>
                  setActiveTopic((prev) => (prev === topic && topic !== '全部' ? '全部' : topic))
                }
                className={`px-2.5 py-1 text-[11.5px] font-medium shrink-0 cursor-pointer ${
                  active ? 'zf-chip-active' : 'zf-chip'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>

        {/* 双列杂志画报瀑布流 */}
        {filteredPosts.length === 0 ? (
          <div className="zf-card p-8 text-center space-y-3 mt-4">
            <MessageCircle className="w-9 h-9 mx-auto opacity-30" style={{ color: 'var(--text-muted)' }} />
            <p className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {tab === 'follow'
                ? '关注列表暂无匹配动态，去「发现」看看或发布你的作品吧。'
                : '暂无符合条件的动态，换个关键词或话题试试。'}
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('discover');
                  setActiveTopic('全部');
                  setSearchQuery('');
                }}
                className="px-3.5 py-1.5 text-[12px] cursor-pointer zf-btn-secondary"
              >
                查看全部发现
              </button>
              <button
                type="button"
                onClick={() => setPublishOpen(true)}
                className="px-3.5 py-1.5 text-[12px] zf-btn-primary cursor-pointer"
              >
                发布作品
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 items-start">
            <div className="space-y-2.5">
              {leftCol.map((post, idx) => renderPostCard(post, idx % 2 === 0))}
            </div>
            <div className="space-y-2.5">
              {rightCol.map((post, idx) => renderPostCard(post, idx % 2 === 1))}
            </div>
          </div>
        )}
      </div>

      {/* 底部居中「+ 发布」按钮（modern 风格自动呈现圆润柔光胶囊） */}
      <button
        type="button"
        onClick={() => setPublishOpen(true)}
        aria-label="发布社区作品"
        className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-4 h-9 zf-btn-primary cursor-pointer"
        style={{
          boxShadow: isModernStyle ? 'var(--glow-brand, var(--shadow-float))' : 'var(--shadow-float)',
          borderRadius: isModernStyle ? '999px' : undefined,
        }}
      >
        <Plus className="w-4 h-4" strokeWidth={2.4} />
        <span className="text-[12.5px] font-semibold tracking-wider">发布</span>
      </button>

      {/* 好友/互动消息弹窗 */}
      {notifOpen && (
        <div
          className="absolute inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
          style={{ backgroundColor: 'var(--backdrop-scrim, rgba(15, 23, 42, 0.45))' }}
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full sm:max-w-[400px] max-h-[82vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
            style={{ backgroundColor: 'var(--bg-page)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3.5 border-b flex items-center justify-between shrink-0"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border)',
                borderBottomWidth: 'var(--border-w)',
              }}
            >
              <div>
                <div className="zf-eyebrow">NOTIFICATIONS</div>
                <h3 className="text-[15px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  互动消息与饭搭子提醒
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] flex items-center gap-1 font-medium"
                  style={{ color: 'var(--success)' }}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  已读
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="关闭消息弹窗"
                  className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-safe">
              {/* 互动通知列表 */}
              <div className="space-y-2.5">
                <div className="zf-eyebrow">RECENT ACTIVITY</div>
                {notifications.map((noti) => (
                  <div key={noti.id} className="zf-card p-3.5 flex gap-3">
                    <span
                      className="w-9 h-9 flex items-center justify-center text-base shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      {noti.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          {noti.fromUser}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {noti.time}
                        </span>
                      </div>
                      <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {noti.action}
                      </p>
                      <div
                        className="mt-1.5 px-2.5 py-1.5 text-[11.5px] font-medium"
                        style={{
                          backgroundColor: 'var(--bg-soft)',
                          color: 'var(--brand-strong)',
                          borderLeft: '2px solid var(--brand)',
                          borderRadius: 'var(--r-chip)',
                        }}
                      >
                        {noti.targetTitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* 快捷加好友推荐 */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 zf-eyebrow">
                  <UserPlus className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                  <span>SUGGESTED FRIENDS</span>
                </div>
                {profile.friends.slice(0, 3).map((frd) => (
                  <div key={frd.id} className="zf-card p-3 flex items-center gap-3">
                    <span
                      className="w-9 h-9 flex items-center justify-center text-base shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      {frd.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {frd.nickname}
                      </div>
                      <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {frd.personaLabel} · {frd.bio}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFriend(frd.id)}
                      className={`px-2.5 py-1 text-[11px] font-semibold shrink-0 cursor-pointer ${
                        frd.isAdded ? 'zf-btn-secondary' : 'zf-btn-primary'
                      }`}
                    >
                      {frd.isAdded ? '已是好友' : '加好友'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 弹窗挂载 */}
      <PublishPostModal open={publishOpen} onClose={() => setPublishOpen(false)} />
      <MarketModal open={marketOpen} onClose={() => setMarketOpen(false)} />
      <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />
    </div>
  );
};

export default CommunityPage;
