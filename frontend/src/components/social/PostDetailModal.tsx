import React, { useEffect, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  ChevronRight,
  Globe,
  Heart,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { FoodArt } from '../FoodArt';
import { SubPageHeader } from '../common/SubPageHeader';
import type { CommunityPost } from '../../types';

export interface PostDetailModalProps {
  postId: string | null;
  onClose: () => void;
  isPrivate?: boolean;
  onToggleVisibility?: (postId: string) => void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  postId,
  onClose,
  isPrivate,
  onToggleVisibility,
}) => {
  const {
    posts,
    getRecipeById,
    isLiked,
    toggleLike,
    isFavorited,
    toggleFavorite,
    addPostComment,
    togglePostVisibility,
    deletePost,
    openDmWith,
    navigate,
    showToast,
  } = useApp();

  const [commentText, setCommentText] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [flowerSent, setFlowerSent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [coverError, setCoverError] = useState(false);

  const post: CommunityPost | undefined = postId
    ? posts.find((p) => p.id === postId)
    : undefined;

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open: Boolean(post),
    onClose: () => {
      if (deleting) return;
      if (confirmDelete) {
        setConfirmDelete(false);
      } else {
        onClose();
      }
    },
    disableEscapeClose: deleting,
  });

  useEffect(() => {
    setCommentText('');
    setSubmittingComment(false);
    setFlowerSent(false);
    setConfirmDelete(false);
    setDeleting(false);
    setCoverError(false);
  }, [postId]);

  useEffect(() => {
    setCoverError(false);
  }, [post?.imageUrl]);

  if (!post) return null;

  const resolvedPrivate = typeof isPrivate === 'boolean' ? isPrivate : Boolean(post.isPrivate);
  const handleToggleVisibility = (id: string) => {
    if (onToggleVisibility) {
      onToggleVisibility(id);
    } else {
      void togglePostVisibility(id);
    }
  };

  const liked = isLiked('notes', post.id);
  const favorited = isFavorited('notes', post.id);
  const linkedRecipe = post.recipeId ? getRecipeById(post.recipeId) : undefined;

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submittingComment) return;
    const text = commentText;
    setSubmittingComment(true);
    try {
      await addPostComment(post.id, text);
      setCommentText((cur) => (cur === text ? '' : cur));
    } catch {
      // 错误提示由 AppContext 统一处理
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSendFlower = () => {
    if (!liked) {
      void toggleLike('notes', post.id).catch(() => {});
    }
    setFlowerSent(true);
    showToast('已送出温暖鼓励，厨艺加油 +1', 'success');
  };

  const handleOpenDm = () => {
    onClose();
    openDmWith(post.author, post.authorAvatar);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={post.title ? `作品详情：${post.title}` : '作品详情'}
        tabIndex={-1}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl relative outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={post.author}
          subtitle={`${post.city} · ${post.createdAt}`}
          onBack={onClose}
          rightSlot={
            post.isMine ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleToggleVisibility(post.id)}
                  aria-label={resolvedPrivate ? '恢复公开' : '设为私密'}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    resolvedPrivate
                      ? 'bg-[#FDF1E8] text-[#C8643B] border border-[#E99A68]/45'
                      : 'bg-[#E8EFE3] text-[#42483F] hover:bg-[#DCE7D5]'
                  }`}
                >
                  {resolvedPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                  <span>{resolvedPrivate ? '私密' : '公开'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="删除作品"
                  className="w-8 h-8 rounded-full bg-[#FCECE8] hover:bg-[#F9DFD8] text-[#D96B52] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenDm}
                className="px-3 py-1.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-[0_3px_10px_rgba(145,169,130,0.25)]"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>发私信</span>
              </button>
            )
          }
        />

        {/* 内容滚动区 */}
        <div className="flex-1 overflow-y-auto no-scrollbar">
          {/* 封面图（全宽沉浸式展示，加载失败平滑回退 FoodArt 品牌占位） */}
          <div className="relative bg-[#E8EFE3]">
            {post.imageUrl && !coverError ? (
              <img
                src={post.imageUrl}
                alt={post.title || '厨房作品'}
                onError={() => setCoverError(true)}
                className="w-full max-h-[340px] object-cover block"
              />
            ) : (
              <FoodArt kind={post.art} className="w-full h-56" rounded="rounded-none" showSteam />
            )}
            {post.encouragementBadge && (
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/92 text-[#5B7350] text-[10.5px] font-bold shadow-xs border border-[#E8EFE3]">
                {post.encouragementBadge}
              </span>
            )}
          </div>

          <div className="px-4 py-4 space-y-4">
            {/* 审核状态提醒条（仅作者本人可见待审/未通过作品） */}
            {post.moderationStatus && post.moderationStatus !== 'approved' && (
              <div
                className={`rounded-[16px] px-3.5 py-2.5 text-[12px] border leading-relaxed ${
                  post.moderationStatus === 'pending'
                    ? 'bg-[#FFFBEB] border-[#F59E0B]/45 text-[#92400E]'
                    : 'bg-[#FEF2F2] border-[#EF4444]/40 text-[#991B1B]'
                }`}
              >
                <div className="font-bold">
                  {post.moderationStatus === 'pending'
                    ? '作品审核中（当前仅自己可见，通过后将在社区展示）'
                    : '作品未通过审核（当前仅自己可见，不会在社区公开）'}
                </div>
                {post.moderationReason && (
                  <div className="mt-1 text-[11.5px] opacity-90">
                    说明：{post.moderationReason}
                  </div>
                )}
              </div>
            )}

            {/* 私密提醒条 */}
            {post.isMine && resolvedPrivate && (
              <div className="rounded-[16px] bg-[#FDF1E8] border border-[#E99A68]/45 px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px] text-[#A45D41]">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  <span>当前作品仅自己可见</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleToggleVisibility(post.id)}
                  className="px-2.5 py-1 rounded-full bg-white text-[#42483F] text-[11px] font-semibold cursor-pointer"
                >
                  恢复公开
                </button>
              </div>
            )}

            {/* 作者名片条（含发私信直达） */}
            <div className="bg-white rounded-[18px] p-3 border border-[#E8EFE3] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-10 h-10 rounded-full bg-[#E8EFE3] flex items-center justify-center text-lg shrink-0 border border-[#91A982]/20">
                  {post.authorAvatar}
                </span>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-bold text-[#42483F] truncate">
                    {post.author}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-[#8A9185] mt-0.5">
                    <MapPin className="w-3 h-3 text-[#E99A68]" />
                    <span>{post.city}</span>
                    <span>·</span>
                    <span>{post.createdAt}</span>
                  </div>
                </div>
              </div>
              {!post.isMine && (
                <button
                  type="button"
                  onClick={handleOpenDm}
                  className="px-3 py-1.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#5B7350] text-[11.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>发私信</span>
                </button>
              )}
            </div>

            {/* 标题正文与标签 */}
            <div className="space-y-2.5">
              {post.title && (
                <h2 className="text-[18px] font-bold leading-snug text-[#42483F]">
                  {post.title}
                </h2>
              )}
              {post.content && (
                <p className="text-[13.5px] leading-relaxed whitespace-pre-line text-[#525A4E]">
                  {post.content}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11.5px] font-medium"
                  >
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
                className="w-full bg-white hover:bg-[#FCFDF9] rounded-[18px] p-3 border border-[#E8EFE3] hover:border-[#91A982]/60 flex items-center gap-3 text-left cursor-pointer transition-colors"
              >
                <FoodArt kind={linkedRecipe.art} className="w-14 h-14 rounded-[14px] shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#6E8760]">
                    <BookOpen className="w-3 h-3" />
                    <span>同款食谱直达</span>
                  </div>
                  <div className="text-[13.5px] font-bold truncate mt-0.5 text-[#42483F]">
                    {linkedRecipe.name}
                  </div>
                  <div className="text-[11px] text-[#616A5D] zf-num mt-0.5">
                    {linkedRecipe.cookTime} 分钟 · {linkedRecipe.difficulty} · {linkedRecipe.calories} 千卡
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#91A982] shrink-0" />
              </button>
            )}

            {/* 互动鼓励栏 */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void toggleLike('notes', post.id).catch(() => {})}
                className={`py-2.5 rounded-full text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-num transition-colors border ${
                  liked
                    ? 'bg-[#FDF1E8] text-[#D88246] border-[#E99A68]/50'
                    : 'bg-white text-[#687063] border-[#E8EFE3]'
                }`}
              >
                <Heart className="w-3.5 h-3.5" fill={liked ? 'currentColor' : 'none'} />
                <span>{post.likes}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleFavorite('notes', post.id).catch(() => {})}
                className={`py-2.5 rounded-full text-[12px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                  favorited
                    ? 'bg-[#E8EFE3] text-[#5B7350] border-[#91A982]/60'
                    : 'bg-white text-[#687063] border-[#E8EFE3]'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" fill={favorited ? 'currentColor' : 'none'} />
                <span>{favorited ? '已收藏' : '收藏'}</span>
              </button>

              <button
                type="button"
                onClick={handleSendFlower}
                className={`py-2.5 rounded-full text-[12px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors border ${
                  flowerSent
                    ? 'bg-[#E8EFE3] text-[#5B7350] border-[#91A982]/60'
                    : 'bg-white text-[#687063] border-[#E8EFE3]'
                }`}
              >
                <Award className="w-3.5 h-3.5" />
                <span>{flowerSent ? '已鼓励' : '送鼓励'}</span>
              </button>
            </div>

            {/* 暖心评论区 */}
            <div className="pt-3 border-t border-[#E8EFE3] space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[13.5px] font-bold text-[#42483F]">
                  <MessageCircle className="w-4 h-4 text-[#91A982]" />
                  <span>暖心评论</span>
                </div>
                <span className="text-[11px] text-[#8A9185] zf-num">
                  {post.comments.length} 条
                </span>
              </div>

              {post.comments.length === 0 ? (
                <div className="py-6 px-4 rounded-[18px] bg-white border border-[#E8EFE3] text-center text-[12px] text-[#8A9185]">
                  还没有评论，送上第一句温暖鼓励吧～
                </div>
              ) : (
                <div className="space-y-2">
                  {post.comments.map((cmt) => (
                    <div
                      key={cmt.id}
                      className="bg-white rounded-[16px] p-3 border border-[#E8EFE3] flex gap-2.5"
                    >
                      <span className="w-8 h-8 rounded-full bg-[#E8EFE3] flex items-center justify-center text-sm shrink-0">
                        {cmt.avatar}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[12.5px] font-bold text-[#42483F] truncate">
                              {cmt.author}
                            </span>
                            {cmt.moderationStatus === 'pending' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[9.5px] font-semibold shrink-0">
                                审核中
                              </span>
                            )}
                            {cmt.moderationStatus === 'rejected' && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] text-[9.5px] font-semibold shrink-0">
                                未通过
                              </span>
                            )}
                          </div>
                          <span className="text-[10.5px] text-[#8A9185] shrink-0">{cmt.createdAt}</span>
                        </div>
                        <p className="text-[12.5px] mt-1 leading-relaxed text-[#5C6657]">
                          {cmt.content}
                        </p>
                        {cmt.moderationStatus &&
                          cmt.moderationStatus !== 'approved' &&
                          cmt.moderationReason && (
                            <p className="text-[11px] mt-1 text-[#A45D41]">
                              审核说明：{cmt.moderationReason}
                            </p>
                          )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 底部评论输入框 */}
        <form
          onSubmit={(e) => void handleSendComment(e)}
          className="px-4 py-3 border-t border-[#E8EFE3] bg-[#FAFAF6] flex items-center gap-2 shrink-0 pb-safe"
        >
          <input
            type="text"
            value={commentText}
            disabled={submittingComment}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="写一句温暖鼓励或做饭交流…"
            className="flex-1 px-4 py-2.5 rounded-full bg-white border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] placeholder:text-[#8A9185] outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!commentText.trim() || submittingComment}
            aria-label="发送评论"
            className="w-10 h-10 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0 shadow-[0_4px_12px_rgba(145,169,130,0.25)]"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* 删除二次确认弹层 */}
        {confirmDelete && (
          <div
            className="absolute inset-0 z-30 bg-[#42483F]/35 backdrop-blur-[2px] flex items-center justify-center p-5"
            onClick={() => {
              if (!deleting) setConfirmDelete(false);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-label="确认删除作品"
              className="w-full max-w-[310px] bg-[#FAFAF6] rounded-[24px] p-5 border border-[#E8EFE3] shadow-2xl text-center space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <h4 className="text-[15.5px] font-bold text-[#42483F]">确认删除这篇作品？</h4>
              <p className="text-[12px] text-[#687063] leading-relaxed">
                删除后无法恢复，将同步从社区动态与你的个人主页移除。
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 py-2 rounded-full bg-[#E8EFE3] text-[#42483F] text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    if (deleting) return;
                    setDeleting(true);
                    void deletePost(post.id)
                      .then(() => {
                        setConfirmDelete(false);
                        onClose();
                      })
                      .catch(() => {})
                      .finally(() => setDeleting(false));
                  }}
                  className="flex-1 py-2 rounded-full bg-[#D96B52] text-white text-[12.5px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {deleting ? '删除中…' : '确认删除'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
