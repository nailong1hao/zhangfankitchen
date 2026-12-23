import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquare,
  Pin,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { AdminApiError, adminApi } from '../api';
import type { AdminComment, AdminPost } from '../types';

interface ModerationTabProps {
  initialFilter?: string;
  refreshTick?: number;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onStatsChanged: () => void;
}

const STATUS_TABS = [
  { id: 'pending', label: '待人工复核' },
  { id: 'rejected', label: '已驳回' },
  { id: 'pending_comments', label: '含异常评论' },
  { id: 'approved', label: '已公开' },
  { id: 'all', label: '全部帖子' },
] as const;

const SOURCE_OPTIONS = [
  { id: 'all', label: '全部来源' },
  { id: 'ai', label: 'AI 审查' },
  { id: 'admin', label: '人工审查' },
  { id: 'fallback', label: '降级转人工' },
  { id: 'seed', label: '预置内容' },
] as const;

function StatusBadge({ status }: { status?: string }) {
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-xs font-semibold">
        待人工复核
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
        已驳回
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#E6F1E9] text-[#2F5B3E] text-xs font-semibold">
      已公开
    </span>
  );
}

function RiskMeter({ score, level }: { score?: number; level?: string }) {
  if (score === undefined) return null;
  const barColor =
    level === 'high' || score >= 71
      ? 'bg-[#B8423B]'
      : level === 'medium' || score >= 31
        ? 'bg-[#D97338]'
        : 'bg-[#4E6E58]';
  const textColor =
    level === 'high' || score >= 71
      ? 'text-[#991B1B]'
      : level === 'medium' || score >= 31
        ? 'text-[#9A4E1C]'
        : 'text-[#2F5B3E]';
  return (
    <div className="flex items-center gap-2">
      <div className="w-20 h-1.5 rounded-full bg-[#E6ECE3] overflow-hidden">
        <div className={`h-full ${barColor}`} style={{ width: `${Math.min(100, Math.max(4, score))}%` }} />
      </div>
      <span className={`text-xs font-semibold tabular-nums ${textColor}`}>风险 {score}</span>
    </div>
  );
}

export const ModerationTab: React.FC<ModerationTabProps> = ({
  initialFilter,
  refreshTick = 0,
  onNotify,
  onStatsChanged,
}) => {
  const [statusFilter, setStatusFilter] = useState<string>(initialFilter || 'pending');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [posts, setPosts] = useState<AdminPost[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
    pendingComments: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [previewImage, setPreviewImage] = useState<{ src: string; title: string } | null>(null);
  const [rejectModal, setRejectModal] = useState<{
    kind: 'post' | 'comment';
    postId: string;
    commentId?: string;
    title: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const requestIdRef = useRef(0);
  const lastRefreshTickRef = useRef(refreshTick);

  useEffect(() => {
    if (initialFilter) {
      setStatusFilter(initialFilter);
    }
  }, [initialFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchText);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    if (!previewImage && !rejectModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewImage) setPreviewImage(null);
        else if (rejectModal) setRejectModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewImage, rejectModal]);

  const loadPosts = useCallback(async (silent = false) => {
    const reqId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    try {
      const res = await adminApi.listPosts({
        status: statusFilter,
        source: sourceFilter,
        q: debouncedSearch,
      });
      if (reqId !== requestIdRef.current) return;
      setPosts(res.posts);
      setCounts(res.counts);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof AdminApiError && err.status === 401) return;
      if (!silent) {
        onNotify(err instanceof Error ? err.message : '加载帖子列表失败', 'error');
      }
    } finally {
      if (!silent && reqId === requestIdRef.current) setLoading(false);
    }
  }, [debouncedSearch, onNotify, sourceFilter, statusFilter]);

  const loadPostsRef = useRef(loadPosts);
  loadPostsRef.current = loadPosts;

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    if (refreshTick > 0 && refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      void loadPostsRef.current(true);
    }
  }, [refreshTick]);

  const handleReviewPost = async (
    postId: string,
    status: 'approved' | 'rejected' | 'pending',
    reason?: string,
    isPrivate?: boolean
  ) => {
    setBusyId(postId);
    try {
      await adminApi.reviewPost(postId, { status, reason, notifyAuthor: true });
      onNotify(
        status === 'approved'
          ? isPrivate
            ? '已审核通过（该作品仅作者可见）'
            : '已通过并上线到社区'
          : status === 'rejected'
            ? '已驳回并通知作者'
            : '已退回待复核',
        'success'
      );
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '审核操作失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleAiRecheck = async (post: AdminPost) => {
    setBusyId(post.id);
    try {
      const res = await adminApi.aiRecheckPost(post.id);
      const nextStatus = res.post.moderationStatus ?? 'pending';
      onNotify(
        `Haiku 5.5 复审完成：${
          nextStatus === 'approved' ? '通过' : nextStatus === 'rejected' ? '驳回' : '转人工复核'
        }（风险分 ${res.post.aiScore ?? '-'}）`,
        'info'
      );
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '触发 AI 重审失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handlePin = async (post: AdminPost) => {
    setBusyId(post.id);
    try {
      await adminApi.pinPost(post.id, !post.isPinned);
      onNotify(post.isPinned ? '已取消置顶' : '已置顶至社区首位', 'success');
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '置顶操作失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeletePost = async (post: AdminPost) => {
    const ok = window.confirm(`确认永久删除「${post.title || '未命名作品'}」？删除后无法恢复。`);
    if (!ok) return;
    setBusyId(post.id);
    try {
      await adminApi.deletePost(post.id, '管理员审查后永久移除');
      onNotify('帖子已永久删除并通知作者', 'success');
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '删除帖子失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewComment = async (
    postId: string,
    commentId: string,
    status: 'approved' | 'rejected',
    reason?: string
  ) => {
    setBusyId(`${postId}:${commentId}`);
    try {
      await adminApi.reviewComment(postId, commentId, { status, reason });
      onNotify(status === 'approved' ? '评论已放行展示' : '评论已驳回隐藏', 'success');
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '评论审核失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteComment = async (postId: string, cmt: AdminComment) => {
    const ok = window.confirm(`确认删除来自 ${cmt.author} 的评论？`);
    if (!ok) return;
    setBusyId(`${postId}:${cmt.id}`);
    try {
      await adminApi.deleteComment(postId, cmt.id);
      onNotify('评论已删除', 'success');
      await loadPosts();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '删除评论失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const submitRejectModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModal) return;
    const reason = rejectReason.trim() || '内容暂不符合社区交流规范';
    const current = rejectModal;
    setRejectModal(null);
    setRejectReason('');
    if (current.kind === 'post') {
      await handleReviewPost(current.postId, 'rejected', reason);
    } else if (current.commentId) {
      await handleReviewComment(current.postId, current.commentId, 'rejected', reason);
    }
  };

  const tabCount = (id: string) => {
    if (id === 'pending') return counts.pending;
    if (id === 'rejected') return counts.rejected;
    if (id === 'approved') return counts.approved;
    if (id === 'pending_comments') return counts.pendingComments;
    return counts.all;
  };

  return (
    <div className="space-y-5">
      {/* 筛选栏 */}
      <div className="bg-white rounded-xl border border-[#DCE4D9] p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            const num = tabCount(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#233329] text-white'
                    : 'bg-[#F3F6F1] text-[#45564C] hover:bg-[#E7EEE4]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-[#526358]'
                  }`}
                >
                  {num}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-[#FAFBF9] text-xs text-[#233329] focus:outline-none focus:border-[#4E6E58]"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#7C8B81] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜索标题、正文、作者或评论…"
              className="w-56 sm:w-64 pl-8 pr-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-[#FAFBF9] text-xs text-[#233329] focus:outline-none focus:border-[#4E6E58] focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadPosts()}
            className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-white hover:bg-[#F4F7F2] text-xs font-medium text-[#34453B] inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
        </div>
      </div>

      {/* 帖子审查列表 */}
      {loading && posts.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE4D9] py-16 text-center text-sm text-[#6B7A70]">
          正在加载社区帖子队列…
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE4D9] py-16 text-center space-y-2">
          <p className="text-sm font-medium text-[#34453B]">当前筛选条件下没有帖子</p>
          <p className="text-xs text-[#7A887E]">
            可以切换上方的状态分栏，或清空搜索词查看全部社区内容。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isBusy = busyId === post.id;
            const flaggedComments = post.comments.filter(
              (c) => c.moderationStatus === 'pending' || c.moderationStatus === 'rejected'
            );
            const commentsOpen =
              expandedComments[post.id] ?? (statusFilter === 'pending_comments' && flaggedComments.length > 0);

            return (
              <article
                key={post.id}
                className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row gap-5">
                  {/* 封面缩略图 */}
                  <div className="w-full lg:w-44 h-40 lg:h-36 rounded-xl bg-[#EEF3EC] border border-[#E2E8DF] overflow-hidden shrink-0 flex items-center justify-center relative group">
                    {post.imageUrl && !brokenImages[post.id] ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            src: post.imageUrl!,
                            title: post.title || '作品配图',
                          })
                        }
                        className="w-full h-full relative block focus:outline-none"
                        title="点击查看大图"
                      >
                        <img
                          src={post.imageUrl}
                          alt={post.title || '作品配图'}
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [post.id]: true }))
                          }
                          className="w-full h-full object-cover block"
                        />
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[11px] inline-flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-3 h-3" />
                          <span>大图</span>
                        </span>
                      </button>
                    ) : (
                      <div className="text-center px-3">
                        <div className="text-xs font-medium text-[#5A6D60]">
                          {post.imageUrl ? '图片暂不可用' : '内置插画封面'}
                        </div>
                        <div className="text-[11px] text-[#7D8C82] mt-1">{post.art}</div>
                      </div>
                    )}
                  </div>

                  {/* 正文与 AI 审查信息 */}
                  <div className="flex-1 min-w-0 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={post.moderationStatus} />
                      {post.isPinned && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#233329] text-white text-xs font-medium">
                          <Pin className="w-3 h-3" />
                          已置顶
                        </span>
                      )}
                      {post.isPrivate && (
                        <span className="px-2 py-0.5 rounded-md bg-[#4B5563] text-white text-xs font-medium">
                          仅作者可见
                        </span>
                      )}
                      {post.challengeId && (
                        <span className="px-2 py-0.5 rounded-md bg-[#FDF1E8] text-[#B8561F] text-xs font-medium">
                          关联大赛
                        </span>
                      )}
                      <span className="text-xs text-[#6B7A70]">
                        {post.authorAvatar} {post.author}（{post.city}）
                      </span>
                      <span className="text-xs text-[#87948B] tabular-nums">{post.createdAt}</span>
                    </div>

                    <div>
                      <h4 className="text-base font-bold text-[#233329]">
                        {post.title || '（无标题作品）'}
                      </h4>
                      {post.content && (
                        <p className="mt-1.5 text-sm text-[#49594F] leading-relaxed whitespace-pre-wrap break-words">
                          {post.content}
                        </p>
                      )}
                    </div>

                    {post.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {post.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md bg-[#F3F6F1] text-[#4E6E58] text-xs"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}

                    {post.isPrivate && (
                      <div className="rounded-lg bg-[#F3F4F6] border border-[#E5E7EB] px-3 py-1.5 text-[11px] text-[#4B5563]">
                        该作品已被作者设为私密（仅作者本人可见），审核通过后也不会向其他用户公开。
                      </div>
                    )}

                    {/* AI / 人工审核结论条 */}
                    <div className="rounded-xl bg-[#F8FAF6] border border-[#E4EBE1] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#33463A]">
                          <Bot className="w-3.5 h-3.5 text-[#4E6E58]" />
                          {post.moderationSource === 'ai'
                            ? `AI 审查（${post.aiModel || 'claude-haiku-5-5'}）`
                            : post.moderationSource === 'admin'
                              ? `人工审核（${post.reviewedBy || 'admin'}）`
                              : post.moderationSource === 'fallback'
                                ? '规则兜底转人工'
                                : '预置内容'}
                        </span>
                        <RiskMeter score={post.aiScore} level={post.aiRiskLevel} />
                        {post.aiLabels && post.aiLabels.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {post.aiLabels.map((lbl) => (
                              <span
                                key={lbl}
                                className="px-1.5 py-0.5 rounded bg-white border border-[#DCE4D9] text-[#56665C] text-[11px]"
                              >
                                {lbl}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      {post.reviewedAt && (
                        <span className="text-[11px] text-[#7D8C82] tabular-nums">
                          审于 {post.reviewedAt}
                        </span>
                      )}
                      {post.moderationReason && (
                        <div className="w-full text-[#4D5D53] leading-relaxed">
                          审核意见：{post.moderationReason}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 右侧操作列 */}
                  <div className="lg:w-44 shrink-0 flex flex-row lg:flex-col flex-wrap gap-2 lg:border-l lg:border-[#EEF2EC] lg:pl-5">
                    {post.moderationStatus !== 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReviewPost(post.id, 'approved', undefined, post.isPrivate)}
                        className="flex-1 lg:flex-none px-3 py-2 rounded-lg bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                        <span>{post.isPrivate ? '通过（仅作者可见）' : '通过上线'}</span>
                      </button>
                    )}

                    {post.moderationStatus !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectReason(post.moderationReason || '');
                          setRejectModal({
                            kind: 'post',
                            postId: post.id,
                            title: post.title || '未命名作品',
                          });
                        }}
                        className="flex-1 lg:flex-none px-3 py-2 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#F5C2C0] disabled:opacity-50 text-[#A33630] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>驳回隐藏</span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAiRecheck(post)}
                      className="flex-1 lg:flex-none px-3 py-2 rounded-lg border border-[#D4DDD1] bg-white hover:bg-[#F3F6F1] disabled:opacity-50 text-[#34453B] text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Bot className="w-3.5 h-3.5 text-[#4E6E58]" />
                      <span>AI 重审</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || (Boolean(post.isPrivate) && !post.isPinned)}
                      onClick={() => void handlePin(post)}
                      title={
                        post.isPrivate && !post.isPinned
                          ? '私密作品仅作者可见，不支持社区置顶'
                          : undefined
                      }
                      className="flex-1 lg:flex-none px-3 py-2 rounded-lg border border-[#D4DDD1] bg-white hover:bg-[#F3F6F1] disabled:opacity-50 text-[#34453B] text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Pin className="w-3.5 h-3.5" />
                      <span>{post.isPinned ? '取消置顶' : '置顶帖子'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeletePost(post)}
                      className="flex-1 lg:flex-none px-3 py-2 rounded-lg border border-transparent hover:bg-[#FEF2F2] disabled:opacity-50 text-[#8D4B46] text-xs font-medium inline-flex items-center justify-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除作品</span>
                    </button>
                  </div>
                </div>

                {/* 评论审查折叠条 */}
                <div className="border-t border-[#EEF2EC] bg-[#FAFBF9] px-5 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedComments((prev) => ({ ...prev, [post.id]: !commentsOpen }))
                    }
                    className="w-full flex items-center justify-between text-xs text-[#4D5D53] hover:text-[#233329]"
                  >
                    <span className="inline-flex items-center gap-2 font-medium">
                      <MessageSquare className="w-3.5 h-3.5 text-[#5D7465]" />
                      <span>评论列表（共 {post.comments.length} 条）</span>
                      {flaggedComments.length > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] font-semibold">
                          <ShieldAlert className="w-3 h-3" />
                          {flaggedComments.length} 条待处理/已驳回
                        </span>
                      )}
                    </span>
                    {commentsOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {commentsOpen && (
                    <div className="mt-3 space-y-2 pb-1">
                      {post.comments.length === 0 ? (
                        <div className="text-xs text-[#7D8C82] py-2">暂无评论</div>
                      ) : (
                        post.comments.map((cmt) => {
                          const cmtBusy = busyId === `${post.id}:${cmt.id}`;
                          return (
                            <div
                              key={cmt.id}
                              className="rounded-lg bg-white border border-[#E4EBE1] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-semibold text-[#233329]">
                                    {cmt.avatar} {cmt.author}
                                  </span>
                                  <StatusBadge status={cmt.moderationStatus} />
                                  <RiskMeter score={cmt.aiScore} level={cmt.aiRiskLevel} />
                                  <span className="text-[#85938A] tabular-nums">{cmt.createdAt}</span>
                                </div>
                                <p className="text-xs text-[#3D4E44] leading-relaxed break-words">
                                  {cmt.content}
                                </p>
                                {cmt.moderationReason && (
                                  <p className="text-[11px] text-[#7A6248]">
                                    审查说明：{cmt.moderationReason}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {cmt.moderationStatus !== 'approved' && (
                                  <button
                                    type="button"
                                    disabled={cmtBusy}
                                    onClick={() => void handleReviewComment(post.id, cmt.id, 'approved')}
                                    className="px-2.5 py-1 rounded-md bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-50 text-white text-xs font-medium"
                                  >
                                    放行
                                  </button>
                                )}
                                {cmt.moderationStatus !== 'rejected' && (
                                  <button
                                    type="button"
                                    disabled={cmtBusy}
                                    onClick={() => {
                                      setRejectReason(cmt.moderationReason || '');
                                      setRejectModal({
                                        kind: 'comment',
                                        postId: post.id,
                                        commentId: cmt.id,
                                        title: cmt.content.slice(0, 28),
                                      });
                                    }}
                                    className="px-2.5 py-1 rounded-md bg-[#FEF2F2] hover:bg-[#FEE2E2] disabled:opacity-50 text-[#A33630] border border-[#F5C2C0] text-xs font-medium"
                                  >
                                    驳回
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={cmtBusy}
                                  onClick={() => void handleDeleteComment(post.id, cmt)}
                                  className="px-2.5 py-1 rounded-md border border-[#DCE4D9] hover:bg-[#FEF2F2] disabled:opacity-50 text-[#7D4B47] text-xs"
                                >
                                  删除
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 图片原图放大灯箱 */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center gap-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between text-white text-xs px-1">
              <span className="font-medium truncate max-w-md">{previewImage.title}</span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                aria-label="关闭大图预览"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewImage.src}
              alt={previewImage.title}
              className="max-w-full max-h-[82vh] object-contain rounded-xl shadow-2xl bg-black/30"
            />
          </div>
        </div>
      )}

      {/* 驳回理由弹窗 */}
      {rejectModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1B2720]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setRejectModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4D9] shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-[#233329]">
              驳回{rejectModal.kind === 'post' ? '作品' : '评论'}
            </h3>
            <p className="mt-1 text-xs text-[#6B7A70] truncate">对象：{rejectModal.title}</p>
            <form onSubmit={submitRejectModal} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1.5">
                  驳回说明（将通过站内通知告知作者）
                </label>
                <textarea
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="例如：内容包含站外广告引流信息，修改后可重新发布"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm text-[#233329] focus:outline-none focus:border-[#4E6E58]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD1] text-xs font-medium text-[#45564C] hover:bg-[#F3F6F1]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#B8423B] hover:bg-[#9E352F] text-white text-xs font-semibold"
                >
                  确认驳回
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
