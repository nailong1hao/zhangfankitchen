import React, { useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  ChevronRight,
  Heart,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FoodArt } from '../FoodArt';
import type { CommunityPost } from '../../types';

export interface PostDetailModalProps {
  postId: string | null;
  onClose: () => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({ postId, onClose }) => {
  const {
    posts,
    getRecipeById,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    addPostComment,
    deletePost,
    navigate,
    showToast,
  } = useApp();

  const [commentText, setCommentText] = useState('');
  const [flowerSent, setFlowerSent] = useState(false);

  const post: CommunityPost | undefined = postId
    ? posts.find((p) => p.id === postId)
    : undefined;

  if (!post) return null;

  const liked = isLiked('notes', post.id);
  const favorited = isFavorited('notes', post.id);
  const linkedRecipe = post.recipeId ? getRecipeById(post.recipeId) : undefined;

  const handleSendComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addPostComment(post.id, commentText);
    setCommentText('');
  };

  const handleSendFlower = () => {
    if (!liked) {
      toggleLike('notes', post.id);
    }
    setFlowerSent(true);
    showToast('已送出鼓励徽章，温暖互动 +1', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.5)' }}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[404px] max-h-[88vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部作者信息栏 */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border)', borderBottomWidth: 'var(--border-w)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 flex items-center justify-center text-base shrink-0"
              style={{
                backgroundColor: 'var(--bg-soft)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-btn)',
              }}
            >
              {post.authorAvatar}
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {post.author}
              </div>
              <div className="flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span>{post.createdAt}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="w-3 h-3" />
                  {post.city}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {post.isMine && (
              <button
                type="button"
                onClick={() => {
                  deletePost(post.id);
                  onClose();
                }}
                aria-label="删除作品"
                title="删除作品"
                className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭动态详情"
              className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 内容滚动区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
          {/* 封面图（优先实拍图） */}
          <div className="relative">
            {post.imageUrl ? (
              <img
                src={post.imageUrl}
                alt={post.title}
                className="w-full h-52 object-cover block border"
                style={{
                  borderColor: 'var(--border)',
                  borderRadius: 'var(--r-media)',
                }}
              />
            ) : (
              <FoodArt kind={post.art} className="w-full h-48" showSteam />
            )}
            {post.encouragementBadge && (
              <span
                className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[10px] font-semibold"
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
          </div>

          {/* 标题正文与标签 */}
          <div className="space-y-2">
            <div className="zf-eyebrow">KITCHEN NOTE</div>
            <h3 className="text-[17px] font-bold leading-snug zf-display" style={{ color: 'var(--text-primary)' }}>
              {post.title}
            </h3>
            <p className="text-[13px] leading-relaxed whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
              {post.content}
            </p>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {post.tags.map((tag) => (
                <span key={tag} className="zf-chip px-2 py-0.5 text-[11px] font-medium">
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 关联食谱直达卡 */}
          {linkedRecipe && (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate({ name: 'recipe-learn', recipeId: linkedRecipe.id });
              }}
              className="w-full zf-card p-3 flex items-center gap-3 text-left cursor-pointer"
              style={{ borderLeft: '3px solid var(--brand)' }}
            >
              <FoodArt kind={linkedRecipe.art} className="w-14 h-12 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 text-[10px] font-bold" style={{ color: 'var(--brand)' }}>
                  <BookOpen className="w-3 h-3" />
                  <span>关联同款食谱</span>
                </div>
                <div className="text-[13px] font-bold truncate mt-0.5 zf-display" style={{ color: 'var(--text-primary)' }}>
                  {linkedRecipe.name}
                </div>
                <div className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                  {linkedRecipe.cookTime} 分钟 · {linkedRecipe.difficulty} · {linkedRecipe.calories} kcal
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
            </button>
          )}

          {/* 互动鼓励栏 */}
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => toggleLike('notes', post.id)}
              className="py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-num"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: liked ? 'var(--danger-soft)' : 'var(--bg-soft)',
                color: liked ? 'var(--danger)' : 'var(--text-secondary)',
                border: `var(--border-w) solid ${liked ? 'var(--danger)' : 'var(--border)'}`,
              }}
            >
              <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
              <span>{post.likes}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleFavorite('notes', post.id)}
              className="py-2 text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: favorited ? 'var(--brand-soft)' : 'var(--bg-soft)',
                color: favorited ? 'var(--brand-strong)' : 'var(--text-secondary)',
                border: `var(--border-w) solid ${favorited ? 'var(--brand)' : 'var(--border)'}`,
              }}
            >
              <Bookmark className="w-3.5 h-3.5" fill={favorited ? 'currentColor' : 'none'} />
              <span>{favorited ? '已收藏' : '收藏'}</span>
            </button>

            <button
              type="button"
              onClick={handleSendFlower}
              className="py-2 text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: flowerSent ? 'var(--brand-soft)' : 'var(--bg-soft)',
                color: flowerSent ? 'var(--brand-strong)' : 'var(--text-secondary)',
                border: `var(--border-w) solid ${flowerSent ? 'var(--brand)' : 'var(--border)'}`,
              }}
            >
              <Award className="w-3.5 h-3.5" />
              <span>{flowerSent ? '已鼓励' : '送鼓励'}</span>
            </button>
          </div>

          {/* 暖心评论区 */}
          <div className="pt-3 border-t space-y-3" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                <MessageCircle className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                <span>暖心互动</span>
              </div>
              <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                {post.comments.length} 条
              </span>
            </div>

            {post.comments.length === 0 ? (
              <div
                className="py-5 px-4 text-center text-[12px]"
                style={{
                  backgroundColor: 'var(--bg-page)',
                  color: 'var(--text-muted)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--r-card)',
                }}
              >
                还没有评论，送上第一句温暖鼓励吧。
              </div>
            ) : (
              <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {post.comments.map((cmt) => (
                  <div key={cmt.id} className="py-2.5 flex gap-2.5">
                    <span
                      className="w-7 h-7 flex items-center justify-center text-sm shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-soft)',
                        borderRadius: 'var(--r-btn)',
                      }}
                    >
                      {cmt.avatar}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
                          {cmt.author}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {cmt.createdAt}
                        </span>
                      </div>
                      <p className="text-[12px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {cmt.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 底部评论输入框 */}
        <form
          onSubmit={handleSendComment}
          className="px-4 py-3 border-t flex items-center gap-2 shrink-0 pb-safe"
          style={{
            borderColor: 'var(--border)',
            borderTopWidth: 'var(--border-w)',
            backgroundColor: 'var(--bg-page)',
          }}
        >
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="写一句温暖鼓励或做饭交流…"
            className="flex-1 px-3 py-2 text-[13px] zf-input"
          />
          <button
            type="submit"
            disabled={!commentText.trim()}
            aria-label="发送评论"
            className="w-9 h-9 flex items-center justify-center zf-btn-primary cursor-pointer disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
