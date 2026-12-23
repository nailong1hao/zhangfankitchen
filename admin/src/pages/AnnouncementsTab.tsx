import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, History, Loader2, Megaphone, Send, Trophy } from 'lucide-react';
import { AdminApiError, adminApi } from '../api';
import { ACTION_LABELS, TARGET_TYPE_LABELS } from '../constants/auditLabels';
import type { AdminAuditLog, SiteAnnouncement } from '../types';

interface AnnouncementsTabProps {
  refreshTick?: number;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onStatsChanged: () => void;
}

export const AnnouncementsTab: React.FC<AnnouncementsTabProps> = ({
  refreshTick = 0,
  onNotify,
  onStatsChanged,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);

  const [announcements, setAnnouncements] = useState<SiteAnnouncement[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const requestIdRef = useRef(0);
  const lastRefreshTickRef = useRef(refreshTick);

  const loadAll = useCallback(async (silent = false) => {
    const reqId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    try {
      const [annRes, logRes] = await Promise.all([
        adminApi.listAnnouncements(),
        adminApi.listAuditLogs(),
      ]);
      if (reqId !== requestIdRef.current) return;
      setAnnouncements(annRes.announcements);
      setLogs(logRes.logs);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof AdminApiError && err.status === 401) return;
      if (!silent) {
        onNotify(err instanceof Error ? err.message : '加载公告与日志失败', 'error');
      }
    } finally {
      if (!silent && reqId === requestIdRef.current) setLoading(false);
    }
  }, [onNotify]);

  const loadAllRef = useRef(loadAll);
  loadAllRef.current = loadAll;

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (refreshTick > 0 && refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      void loadAllRef.current(true);
    }
  }, [refreshTick]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      onNotify('请完整填写公告标题和正文', 'error');
      return;
    }
    setSending(true);
    try {
      const res = await adminApi.broadcastAnnouncement(title.trim(), content.trim());
      onNotify(`全站公告已发送给 ${res.announcement.recipientCount} 位用户`, 'success');
      setTitle('');
      setContent('');
      await loadAll();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '发送公告失败', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 左侧：发送全站公告 */}
        <section className="lg:col-span-5 bg-white rounded-xl border border-[#DCE4D9] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#4E6E58]" />
            <h3 className="text-base font-bold text-[#233329]">发送全站系统公告</h3>
          </div>
          <p className="text-xs text-[#64746A] leading-relaxed">
            发送后会立即写入所有正常注册用户的 App 站内通知箱，适用于版本升级提醒、节日活动播报或社区规则说明。
          </p>

          <form onSubmit={handleBroadcast} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#34453B] mb-1.5">公告标题</label>
              <input
                type="text"
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：冬至厨艺打卡福利上线"
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#34453B] mb-1.5">公告正文</label>
              <textarea
                rows={4}
                maxLength={200}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="写清楚活动内容、时间或引导操作（最多 200 字）"
                className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
              />
            </div>

            {/* App 通知预览 */}
            <div className="rounded-xl bg-[#F7F8F4] border border-[#E4EBE1] p-3.5">
              <div className="text-[11px] font-medium text-[#738278] mb-2">App 通知箱样式预览</div>
              <div className="flex items-start gap-2.5 bg-white rounded-lg p-3 border border-[#E8EEE5]">
                <span className="w-8 h-8 rounded-full bg-[#E8EFE3] flex items-center justify-center text-sm shrink-0">
                  <Bell className="w-4 h-4 text-[#4E6E58]" />
                </span>
                <div className="min-w-0 text-xs">
                  <div className="font-semibold text-[#233329]">掌饭小厨官方公告</div>
                  <div className="text-[#4E5E54] mt-0.5 leading-relaxed">
                    {title.trim() ? `${title.trim()}：` : '公告标题：'}
                    {content.trim() || '这里将显示你的公告正文内容'}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{sending ? '正在推送…' : '立即推送全站用户'}</span>
            </button>
          </form>
        </section>

        {/* 右侧：历史推送记录 */}
        <section className="lg:col-span-7 bg-white rounded-xl border border-[#DCE4D9] overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-[#E8EEE5] flex items-center justify-between">
            <h3 className="text-base font-bold text-[#233329]">推送历史（公告与大赛）</h3>
            <span className="text-xs text-[#738278] tabular-nums">共 {announcements.length} 条</span>
          </div>
          <div className="divide-y divide-[#EEF2EC] flex-1 overflow-y-auto max-h-[460px]">
            {loading ? (
              <div className="py-12 text-center text-sm text-[#6B7A70]">正在加载推送记录…</div>
            ) : announcements.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#7A887E]">还没有发送过全站推送</div>
            ) : (
              announcements.map((item) => (
                <div key={item.id} className="px-6 py-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-2">
                      {item.kind === 'challenge_push' ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FDF1E8] text-[#B8561F] text-xs font-medium">
                          <Trophy className="w-3 h-3" />
                          大赛推送
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#E6F1E9] text-[#2F5B3E] text-xs font-medium">
                          <Megaphone className="w-3 h-3" />
                          系统公告
                        </span>
                      )}
                      <span className="text-sm font-semibold text-[#233329]">{item.title}</span>
                    </div>
                    <span className="text-xs text-[#7D8C82] tabular-nums">{item.createdAt}</span>
                  </div>
                  <p className="text-xs text-[#54645A] leading-relaxed">{item.content}</p>
                  <div className="text-[11px] text-[#7D8C82] tabular-nums">
                    送达 {item.recipientCount} 位用户 / 操作人 {item.adminUsername}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* 完整管理员审计日志 */}
      <section className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E8EEE5] flex items-center justify-between">
          <div className="inline-flex items-center gap-2">
            <History className="w-4 h-4 text-[#4E6E58]" />
            <h3 className="text-base font-bold text-[#233329]">管理员操作审计日志</h3>
          </div>
          <span className="text-xs text-[#738278] tabular-nums">最近 {logs.length} 条</span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[#6B7A70]">正在加载日志…</div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#7A887E]">暂无审计日志</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F9FAF7] text-xs text-[#64746A] border-b border-[#E8EEE5]">
                <tr>
                  <th className="px-6 py-3 font-medium">时间</th>
                  <th className="px-4 py-3 font-medium">管理员</th>
                  <th className="px-4 py-3 font-medium">动作</th>
                  <th className="px-4 py-3 font-medium">类型 / 对象</th>
                  <th className="px-6 py-3 font-medium">详细记录</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EC]">
                {logs.map((log) => (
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
                    <td className="px-4 py-3 text-xs text-[#233329] max-w-[220px] truncate">
                      {TARGET_TYPE_LABELS[log.targetType] || log.targetType} /{' '}
                      {log.targetTitle || log.targetId || '-'}
                    </td>
                    <td className="px-6 py-3 text-xs text-[#617066] max-w-[420px] break-words">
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
