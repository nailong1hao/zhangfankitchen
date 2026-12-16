import React, { useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  CheckCheck,
  Heart,
  Mail,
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
    profile,
    posts,
    notifications,
    unreadNotificationCount,
    markAllNotificationsRead,
    unreadDmCount,
    openDmWith,
    cart,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    toggleFriend,
    navigate,
  } = useApp();

  const [tab, setTab] = useState<CommunityTab>('discover');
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
      if (
        activeTopic !== '全部' &&
        !post.tags.some((t) => t.includes(activeTopic.replace('#', '')))
      ) {
        return false;
      }
      if (q) {
        const hay = `${post.title} ${post.content} ${post.author} ${post.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeTopic, cityLabel, posts, searchQuery, tab]);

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
        className="bg-white rounded-[18px] overflow-hidden border border-[#E8EFE3] hover:border-[#91A982]/60 shadow-[0_3px_12px_rgba(66,72,63,0.04)] cursor-pointer flex flex-col transition-colors"
      >
        {/* 封面图或美食插画 */}
        <div className={`relative bg-[#E8EFE3] ${tallVariant ? 'aspect-[4/5]' : 'aspect-[1/1]'}`}>
          {post.imageUrl ? (
            <img
              src={post.imageUrl}
              alt={post.title}
              className="w-full h-full object-cover block"
            />
          ) : (
            <FoodArt kind={post.art} className="w-full h-full" rounded="rounded-none" />
          )}

          {post.encouragementBadge && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-white/92 text-[#5B7350] text-[9.5px] font-bold shadow-2xs">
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
            className={`absolute top-2 right-2 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors shadow-2xs ${
              fav
                ? 'bg-[#91A982] text-white'
                : 'bg-white/90 text-[#687063] hover:bg-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" fill={fav ? 'currentColor' : 'none'} />
          </button>

          {post.tags[0] && (
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-white/90 text-[#5B7350] text-[10px] font-medium max-w-[84%] truncate">
              {post.tags[0]}
            </span>
          )}
        </div>

        {/* 卡片内容 */}
        <div className="p-2.5 flex-1 flex flex-col justify-between gap-2">
          <h3 className="text-[12.5px] font-bold text-[#42483F] leading-snug line-clamp-2">
            {post.title}
          </h3>

          <div className="flex items-center justify-between gap-1 text-[11px] text-[#8A9185]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[10.5px] flex items-center justify-center shrink-0">
                {post.authorAvatar}
              </span>
              <span className="truncate">{post.author}</span>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleLike('notes', post.id);
              }}
              aria-label="点赞鼓励"
              className={`inline-flex items-center gap-0.5 shrink-0 cursor-pointer zf-num ${
                liked ? 'text-[#E99A68] font-semibold' : 'text-[#8A9185]'
              }`}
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
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAF6]">
      {/* 固定顶部操作区：关注 / 发现 / 城市 + 市集 / 私信 / 通知 + 固定搜索框 */}
      <header className="shrink-0 pt-safe px-4 pb-2.5 bg-[#FAFAF6] border-b border-[#E8EFE3] space-y-2.5 z-20">
        <div className="flex items-center justify-between gap-2">
          <nav className="flex items-center gap-5" aria-label="社区频道">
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
                  className={`relative pb-1 text-[15px] cursor-pointer transition-colors ${
                    active ? 'font-bold text-[#42483F]' : 'font-medium text-[#8A9185]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && (
                    <span className="absolute bottom-0 left-0.5 right-0.5 h-[2.5px] rounded-full bg-[#91A982]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setMarketOpen(true)}
              aria-label="打开掌饭市集"
              className="relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FDF1E8] hover:bg-[#FAE4D8] border border-[#E99A68]/40 text-[#A45D41] text-[12px] font-bold cursor-pointer transition-colors"
            >
              <Store className="w-3.5 h-3.5" />
              <span>市集</span>
              {cartCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#91A982] text-white text-[9.5px] font-bold flex items-center justify-center zf-num">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate({ name: 'messages' })}
              aria-label="私信消息"
              className="relative w-8 h-8 rounded-full bg-white hover:bg-[#E8EFE3]/70 border border-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Mail className="w-4 h-4" strokeWidth={1.9} />
              {unreadDmCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E99A68] text-white text-[9.5px] font-bold flex items-center justify-center border border-white zf-num">
                  {unreadDmCount > 99 ? '99+' : unreadDmCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleOpenNotifications}
              aria-label="互动通知"
              className="relative w-8 h-8 rounded-full bg-white hover:bg-[#E8EFE3]/70 border border-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Bell className="w-4 h-4" strokeWidth={1.9} />
              {unreadNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D96B52] text-white text-[9.5px] font-bold flex items-center justify-center border border-white zf-num">
                  {unreadNotificationCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* 固定圆润搜索框 */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#8A9185] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索话题（如 #新手首秀）、菜名或厨友"
            className="w-full bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-full pl-9 pr-8 py-1.5 text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[#687063] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </header>

      {/* 主体滚动区 */}
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-28 space-y-3 no-scrollbar">
        {/* 同城切换横幅 */}
        {tab === 'local' && (
          <div className="bg-[#E8EFE3]/75 rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-[#42483F] font-medium truncate">
              <MapPin className="w-3.5 h-3.5 text-[#E99A68] shrink-0" />
              <span className="truncate">当前同城频道：{cityLabel}</span>
            </span>
            <button
              type="button"
              onClick={() => navigate({ name: 'city-picker' })}
              className="text-[11.5px] font-semibold text-[#5B7350] bg-white hover:bg-[#FAFAF6] px-2.5 py-1 rounded-full shrink-0 cursor-pointer border border-[#E8EFE3]"
            >
              切换城市
            </button>
          </div>
        )}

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
                className={`px-3 py-1 rounded-full text-[11.5px] font-semibold shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#91A982] text-white'
                    : 'bg-white text-[#687063] border border-[#E8EFE3] hover:bg-[#E8EFE3]/60'
                }`}
              >
                {topic}
              </button>
            );
          })}
        </div>

        {/* 双列瀑布流动态墙 */}
        {filteredPosts.length === 0 ? (
          <div className="bg-white rounded-[22px] p-8 border border-[#E8EFE3] text-center space-y-3 mt-4">
            <MessageCircle className="w-9 h-9 mx-auto text-[#8A9185] opacity-35" />
            <p className="text-[13px] text-[#8A9185]">
              {tab === 'local'
                ? `「${cityLabel}」同城频道暂无匹配动态`
                : tab === 'follow'
                  ? '关注列表暂无匹配动态，去「发现」逛逛或发布作品吧'
                  : '暂无符合条件的动态，换个关键词或话题试试'}
            </p>
            <div className="flex justify-center gap-2 flex-wrap">
              {tab === 'local' && (
                <button
                  type="button"
                  onClick={() => navigate({ name: 'city-picker' })}
                  className="px-3.5 py-1.5 rounded-full bg-[#91A982] text-white text-[12px] font-semibold cursor-pointer"
                >
                  切换其他城市
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setTab('discover');
                  setActiveTopic('全部');
                  setSearchQuery('');
                }}
                className="px-3.5 py-1.5 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12px] font-semibold cursor-pointer"
              >
                回「发现」逛逛
              </button>
              <button
                type="button"
                onClick={() => setPublishOpen(true)}
                className="px-3.5 py-1.5 rounded-full bg-[#E99A68] text-white text-[12px] font-semibold cursor-pointer"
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

      {/* 底部居中柔绿圆角正方形「+」发表作品悬浮按钮 */}
      <button
        type="button"
        onClick={() => setPublishOpen(true)}
        aria-label="发表厨房作品"
        title="发表作品"
        className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 w-11 h-11 rounded-[14px] bg-[#91A982] hover:bg-[#7F9870] active:scale-95 text-white shadow-[0_6px_18px_rgba(91,115,80,0.32)] border border-white/85 flex items-center justify-center transition-all cursor-pointer"
      >
        <Plus className="w-6 h-6" strokeWidth={2.5} />
      </button>

      {/* 互动消息弹层 */}
      {notifOpen && (
        <div
          className="absolute inset-0 z-40 bg-[#42483F]/35 backdrop-blur-[2px] flex items-end justify-center animate-zf-fade"
          onClick={() => setNotifOpen(false)}
        >
          <div
            className="w-full max-h-[82%] bg-[#FAFAF6] rounded-t-[28px] border-t border-[#E8EFE3] flex flex-col overflow-hidden animate-zf-pop shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[#E8EFE3] bg-white flex items-center justify-between shrink-0">
              <div>
                <div className="text-[10px] font-bold tracking-wider uppercase text-[#6E8760]">
                  NOTIFICATIONS
                </div>
                <h3 className="text-[15.5px] font-bold text-[#42483F] mt-0.5">
                  互动消息与饭搭子提醒
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] flex items-center gap-1 font-semibold text-[#6E8760]">
                  <CheckCheck className="w-3.5 h-3.5" />
                  已读
                </span>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="关闭消息弹窗"
                  className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar pb-safe">
              {/* 互动通知列表 */}
              <div className="space-y-2.5">
                <div className="text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                  RECENT ACTIVITY
                </div>
                {notifications.map((noti) => (
                  <div
                    key={noti.id}
                    className="bg-white rounded-[18px] p-3.5 border border-[#E8EFE3] flex gap-3"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#E8EFE3] flex items-center justify-center text-base shrink-0">
                      {noti.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[#42483F]">
                          {noti.fromUser}
                        </span>
                        <span className="text-[10.5px] text-[#8A9185]">{noti.time}</span>
                      </div>
                      <p className="text-[12px] mt-0.5 text-[#687063]">{noti.action}</p>
                      <div className="mt-1.5 px-2.5 py-1.5 rounded-[12px] bg-[#E8EFE3]/70 text-[#5B7350] text-[11.5px] font-medium">
                        {noti.targetTitle}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* 快捷加好友/私信推荐 */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase text-[#6E8760]">
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>SUGGESTED FRIENDS</span>
                </div>
                {profile.friends.slice(0, 3).map((frd) => (
                  <div
                    key={frd.id}
                    className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex items-center gap-2.5"
                  >
                    <span className="w-9 h-9 rounded-full bg-[#E8EFE3] flex items-center justify-center text-base shrink-0">
                      {frd.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-bold text-[#42483F] truncate">
                        {frd.nickname}
                      </div>
                      <div className="text-[11px] text-[#8A9185] truncate">
                        {frd.personaLabel} · {frd.bio}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        openDmWith(frd.nickname, frd.avatar);
                      }}
                      className="px-2.5 py-1 rounded-full bg-[#FDF1E8] text-[#D88246] text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      私信
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFriend(frd.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 cursor-pointer ${
                        frd.isAdded ? 'bg-[#E8EFE3] text-[#5B7350]' : 'bg-[#91A982] text-white'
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

      {/* 全屏详情 / 发布 / 市集 */}
      <PublishPostModal open={publishOpen} onClose={() => setPublishOpen(false)} />
      <MarketModal open={marketOpen} onClose={() => setMarketOpen(false)} />
      <PostDetailModal postId={selectedPostId} onClose={() => setSelectedPostId(null)} />
    </div>
  );
};

export default CommunityPage;
