import React from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Database,
  Megaphone,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import type { OverviewResponse } from '../types';

export type AdminNavKey = 'overview' | 'moderation' | 'challenges' | 'governance' | 'announcements';

interface OverviewTabProps {
  data: OverviewResponse | null;
  loading: boolean;
  onJump: (tab: AdminNavKey, subFilter?: string) => void;
}

const ACTION_LABELS: Record<string, string> = {
  admin_login: '登录后台',
  post_approved: '通过帖子',
  post_rejected: '驳回帖子',
  post_pending: '退回待审',
  post_ai_recheck: '触发 AI 重审',
  post_pin: '置顶帖子',
  post_unpin: '取消置顶',
  post_delete: '删除帖子',
  comment_approved: '通过评论',
  comment_rejected: '驳回评论',
  comment_delete: '删除评论',
  challenge_create: '创建大赛',
  challenge_create_and_push: '发布并推送大赛',
  challenge_update: '编辑大赛',
  challenge_push: '推送大赛通知',
  challenge_delete: '删除大赛',
  user_ban: '暂停用户',
  user_unban: '恢复用户',
  user_reset_password: '重置密码',
  creative_delete: '删除创意配方',
  seasonal_delete: '删除时令风味',
  announcement_broadcast: '群发全站公告',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (days > 0) return `${days} 天 ${hours} 小时`;
  if (hours > 0) return `${hours} 小时 ${mins} 分钟`;
  return `${mins} 分钟`;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({ data, loading, onJump }) => {
  if (loading && !data) {
    return (
      <div className="py-20 text-center text-sm text-[#6B7A70]">正在加载运营总览数据…</div>
    );
  }
  if (!data) {
    return (
      <div className="py-20 text-center text-sm text-[#A33630]">
        未能获取总览数据，请点击右上角刷新重试。
      </div>
    );
  }

  const { stats, system, recentAuditLogs } = data;
  const totalPending = stats.pendingPosts + stats.pendingComments;

  return (
    <div className="space-y-6">
      {/* 核心指标条 */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#DCE4D9] p-5">
          <div className="flex items-center justify-between text-xs text-[#64746A]">
            <span>注册用户</span>
            <Users className="w-4 h-4 text-[#4E6E58]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#233329] tabular-nums">
            {stats.totalUsers}
          </div>
          <div className="mt-1.5 text-xs text-[#6B7A70]">
            已暂停 {stats.bannedUsers} 位
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#DCE4D9] p-5">
          <div className="flex items-center justify-between text-xs text-[#64746A]">
            <span>社区作品</span>
            <CheckCircle2 className="w-4 h-4 text-[#4E6E58]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#233329] tabular-nums">
            {stats.totalPosts}
          </div>
          <div className="mt-1.5 text-xs text-[#6B7A70]">
            已公开 {stats.approvedPosts} 篇，已驳回 {stats.rejectedPosts} 篇
          </div>
        </div>

        <button
          type="button"
          onClick={() => onJump('moderation', stats.pendingPosts > 0 ? 'pending' : 'pending_comments')}
          className={`text-left rounded-xl border p-5 transition-colors ${
            totalPending > 0
              ? 'bg-[#FFF9F2] border-[#EC834A]/50 hover:border-[#EC834A]'
              : 'bg-white border-[#DCE4D9] hover:border-[#9EB3A3]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-[#64746A]">
            <span>待人工复核</span>
            <ShieldAlert
              className={`w-4 h-4 ${totalPending > 0 ? 'text-[#D97338]' : 'text-[#4E6E58]'}`}
            />
          </div>
          <div
            className={`mt-3 text-3xl font-bold tabular-nums ${
              totalPending > 0 ? 'text-[#B8561F]' : 'text-[#233329]'
            }`}
          >
            {totalPending}
          </div>
          <div className="mt-1.5 text-xs text-[#6B7A70]">
            帖子 {stats.pendingPosts} 篇，评论 {stats.pendingComments} 条
          </div>
        </button>

        <button
          type="button"
          onClick={() => onJump('challenges')}
          className="text-left bg-white rounded-xl border border-[#DCE4D9] hover:border-[#9EB3A3] p-5 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#64746A]">
            <span>美食大赛</span>
            <Trophy className="w-4 h-4 text-[#D97338]" />
          </div>
          <div className="mt-3 text-3xl font-bold text-[#233329] tabular-nums">
            {stats.activeChallenges}
            <span className="text-base font-normal text-[#7B8B80]"> / {stats.totalChallenges}</span>
          </div>
          <div className="mt-1.5 text-xs text-[#6B7A70]">
            累计参与 {stats.totalChallengeParticipants} 人次
          </div>
        </button>
      </section>

      {/* 中部两栏：待办与快捷操作 + AI 与服务运行态 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-xl border border-[#DCE4D9] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#233329]">快捷调度</h3>
            <span className="text-xs text-[#728278]">直达高频管理动作</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={() => onJump('moderation', 'pending')}
              className="p-4 rounded-xl border border-[#E2E8DF] hover:border-[#4E6E58] bg-[#FAFBF9] text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#233329]">处理待复核帖子</span>
                <span className="px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#B8561F] text-xs font-semibold tabular-nums">
                  {stats.pendingPosts}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#67766C] leading-relaxed">
                查看 Haiku 5.5 标记存疑的帖子与纯图作品，一键放行或驳回。
              </p>
            </button>

            <button
              type="button"
              onClick={() => onJump('moderation', 'pending_comments')}
              className="p-4 rounded-xl border border-[#E2E8DF] hover:border-[#4E6E58] bg-[#FAFBF9] text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#233329]">复核异常评论</span>
                <span className="px-2 py-0.5 rounded-full bg-[#FDF1E8] text-[#B8561F] text-xs font-semibold tabular-nums">
                  {stats.pendingComments + stats.rejectedComments}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-[#67766C] leading-relaxed">
                排查被 AI 拦截或转人工的评论，支持恢复展示或永久删除。
              </p>
            </button>

            <button
              type="button"
              onClick={() => onJump('challenges')}
              className="p-4 rounded-xl border border-[#E2E8DF] hover:border-[#D97338] bg-[#FAFBF9] text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#233329]">发布与推送官方大赛</span>
                <Trophy className="w-4 h-4 text-[#D97338]" />
              </div>
              <p className="mt-1.5 text-xs text-[#67766C] leading-relaxed">
                配置新一期主题厨艺赛，一键推送通知到全站用户消息箱。
              </p>
            </button>

            <button
              type="button"
              onClick={() => onJump('announcements')}
              className="p-4 rounded-xl border border-[#E2E8DF] hover:border-[#4E6E58] bg-[#FAFBF9] text-left transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#233329]">发送全站系统公告</span>
                <Megaphone className="w-4 h-4 text-[#4E6E58]" />
              </div>
              <p className="mt-1.5 text-xs text-[#67766C] leading-relaxed">
                已发出 {stats.totalAnnouncements} 次推送，向所有正常用户群发通知。
              </p>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-[#DCE4D9] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#233329]">AI 审查与服务状态</h3>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                system.aiConfigured
                  ? 'bg-[#E6F1E9] text-[#2F5B3E]'
                  : 'bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{system.aiConfigured ? 'AI 在线' : '仅本地兜底'}</span>
            </span>
          </div>

          <dl className="divide-y divide-[#EEF2EC] text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">审查模型</dt>
              <dd className="font-medium text-[#233329] tabular-nums">{system.aiModerationModel}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">AI 已审查帖子</dt>
              <dd className="font-medium text-[#233329] tabular-nums">{stats.aiModeratedPosts} 篇</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">数据库体积</dt>
              <dd className="font-medium text-[#233329] tabular-nums inline-flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-[#5D7465]" />
                {formatBytes(system.dbSizeBytes)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">最近落盘时间</dt>
              <dd className="font-medium text-[#233329] tabular-nums">{system.lastSyncedAt}</dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">内容资产规模</dt>
              <dd className="font-medium text-[#233329] tabular-nums">
                菜谱 {stats.totalRecipes} / 创意 {stats.totalCreatives} / 时令 {stats.totalSeasonalDishes}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-[#66766C]">服务运行时长</dt>
              <dd className="font-medium text-[#233329] tabular-nums">
                {formatUptime(system.uptimeSec)} ({system.nodeVersion})
              </dd>
            </div>
          </dl>

          {!system.aiConfigured && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#F59E0B]/40 p-3 text-xs text-[#92400E] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                当前服务端未检测到 AI 上游密钥，发帖与评论会自动进入人工复核队列以保证内容安全。
              </span>
            </div>
          )}
        </div>
      </section>

      {/* 最近管理员审计日志 */}
      <section className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8EEE5] flex items-center justify-between">
          <h3 className="text-base font-bold text-[#233329]">近期操作记录</h3>
          <button
            type="button"
            onClick={() => onJump('announcements')}
            className="text-xs font-medium text-[#4E6E58] hover:text-[#233329]"
          >
            查看完整日志
          </button>
        </div>

        {recentAuditLogs.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#7A887E]">
            暂无管理员操作记录
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F9FAF7] text-xs text-[#64746A] border-b border-[#E8EEE5]">
                <tr>
                  <th className="px-6 py-3 font-medium">时间</th>
                  <th className="px-4 py-3 font-medium">操作人</th>
                  <th className="px-4 py-3 font-medium">动作</th>
                  <th className="px-4 py-3 font-medium">对象</th>
                  <th className="px-6 py-3 font-medium">详情</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EC]">
                {recentAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAFBF9]">
                    <td className="px-6 py-3 text-xs text-[#6D7C72] tabular-nums whitespace-nowrap">
                      {log.createdAt}
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-[#233329] whitespace-nowrap">
                      {log.adminUsername}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#EEF3EC] text-[#355240] text-xs font-medium">
                        {ACTION_LABELS[log.action] || log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#233329] max-w-[200px] truncate">
                      {log.targetTitle || log.targetId || '-'}
                    </td>
                    <td className="px-6 py-3 text-xs text-[#617066] max-w-[360px] truncate">
                      {log.detail || '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
