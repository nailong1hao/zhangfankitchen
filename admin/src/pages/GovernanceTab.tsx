import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Ban,
  ExternalLink,
  KeyRound,
  Leaf,
  Loader2,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { AdminApiError, adminApi } from '../api';
import type { AdminCreative, AdminMember, AdminSeasonalDish } from '../types';

interface GovernanceTabProps {
  refreshTick?: number;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onStatsChanged: () => void;
}

type SubTab = 'users' | 'creatives' | 'seasonal';

export const GovernanceTab: React.FC<GovernanceTabProps> = ({
  refreshTick = 0,
  onNotify,
  onStatsChanged,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('users');
  const [users, setUsers] = useState<AdminMember[]>([]);
  const [creatives, setCreatives] = useState<AdminCreative[]>([]);
  const [seasonal, setSeasonal] = useState<AdminSeasonalDish[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [debouncedUserSearch, setDebouncedUserSearch] = useState('');
  const [userStatus, setUserStatus] = useState('all');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [brokenMedia, setBrokenMedia] = useState<Record<string, boolean>>({});

  const [banModal, setBanModal] = useState<AdminMember | null>(null);
  const [banReason, setBanReason] = useState('');
  const [pwdModal, setPwdModal] = useState<AdminMember | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const requestIdRef = useRef(0);
  const lastRefreshTickRef = useRef(refreshTick);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedUserSearch(userSearch);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [userSearch]);

  const switchSubTab = (next: SubTab) => {
    if (next !== subTab) {
      setLoading(true);
      setSubTab(next);
    }
  };

  const loadData = useCallback(async (silent = false) => {
    const reqId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    try {
      if (subTab === 'users') {
        const res = await adminApi.listUsers({ q: debouncedUserSearch, status: userStatus });
        if (reqId !== requestIdRef.current) return;
        setUsers(res.users);
      } else if (subTab === 'creatives') {
        const res = await adminApi.listCreatives();
        if (reqId !== requestIdRef.current) return;
        setCreatives(res.creatives);
      } else {
        const res = await adminApi.listSeasonal();
        if (reqId !== requestIdRef.current) return;
        setSeasonal(res.seasonalDishes);
      }
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof AdminApiError && err.status === 401) return;
      if (!silent) {
        onNotify(err instanceof Error ? err.message : '加载治理列表失败', 'error');
      }
    } finally {
      if (!silent && reqId === requestIdRef.current) setLoading(false);
    }
  }, [debouncedUserSearch, onNotify, subTab, userStatus]);

  const loadDataRef = useRef(loadData);
  loadDataRef.current = loadData;

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (refreshTick > 0 && refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      void loadDataRef.current(true);
    }
  }, [refreshTick]);

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banModal) return;
    setSubmitting(true);
    try {
      await adminApi.banUser(banModal.id, true, banReason.trim());
      onNotify(`已暂停账号 ${banModal.username}`, 'success');
      setBanModal(null);
      setBanReason('');
      await loadData();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '操作失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnban = async (member: AdminMember) => {
    setBusyId(`user:${member.id}`);
    try {
      await adminApi.banUser(member.id, false);
      onNotify(`已恢复账号 ${member.username} 正常使用`, 'success');
      await loadData();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '恢复账号失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdModal) return;
    if (newPassword.length < 4) {
      onNotify('新密码至少 4 位', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await adminApi.resetUserPassword(pwdModal.id, newPassword);
      onNotify(`已重置 ${pwdModal.username} 的登录密码`, 'success');
      setPwdModal(null);
      setNewPassword('');
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '重置密码失败', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteCreative = async (item: AdminCreative) => {
    if (!window.confirm(`确认删除创意配方「${item.title}」？`)) return;
    setBusyId(`creative:${item.id}`);
    try {
      await adminApi.deleteCreative(item.id);
      onNotify('创意配方已下架删除', 'success');
      await loadData();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '删除失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSeasonal = async (item: AdminSeasonalDish) => {
    if (!window.confirm(`确认删除时令风味「${item.name}」及其关联探店推荐？`)) return;
    setBusyId(`seasonal:${item.id}`);
    try {
      await adminApi.deleteSeasonal(item.id);
      onNotify('时令风味已删除', 'success');
      await loadData();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '删除失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 子页签切换 */}
      <div className="bg-white rounded-xl border border-[#DCE4D9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => switchSubTab('users')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              subTab === 'users'
                ? 'bg-[#233329] text-white'
                : 'bg-[#F3F6F1] text-[#45564C] hover:bg-[#E7EEE4]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>注册用户</span>
          </button>
          <button
            type="button"
            onClick={() => switchSubTab('creatives')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              subTab === 'creatives'
                ? 'bg-[#233329] text-white'
                : 'bg-[#F3F6F1] text-[#45564C] hover:bg-[#E7EEE4]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>创意配方</span>
          </button>
          <button
            type="button"
            onClick={() => switchSubTab('seasonal')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              subTab === 'seasonal'
                ? 'bg-[#233329] text-white'
                : 'bg-[#F3F6F1] text-[#45564C] hover:bg-[#E7EEE4]'
            }`}
          >
            <Leaf className="w-3.5 h-3.5" />
            <span>时令风味</span>
          </button>
        </div>

        {subTab === 'users' && (
          <div className="flex items-center gap-2">
            <select
              value={userStatus}
              onChange={(e) => setUserStatus(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-[#FAFBF9] text-xs text-[#233329]"
            >
              <option value="all">全部账号</option>
              <option value="active">正常使用</option>
              <option value="banned">已暂停</option>
            </select>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7C8B81] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="搜索用户名、昵称或城市…"
                className="w-52 pl-8 pr-3 py-1.5 rounded-lg border border-[#D4DDD1] bg-[#FAFBF9] text-xs focus:outline-none focus:border-[#4E6E58] focus:bg-white"
              />
            </div>
          </div>
        )}
      </div>

      {/* 注册用户表 */}
      {subTab === 'users' && (
        <div className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden">
          {loading ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">正在加载用户列表…</div>
          ) : users.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">没有匹配的注册用户</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F9FAF7] text-xs text-[#64746A] border-b border-[#E8EEE5]">
                  <tr>
                    <th className="px-5 py-3 font-medium">用户</th>
                    <th className="px-4 py-3 font-medium">城市 / 饮食目标</th>
                    <th className="px-4 py-3 font-medium">活跃统计</th>
                    <th className="px-4 py-3 font-medium">状态</th>
                    <th className="px-5 py-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-full bg-[#EEF3EC] flex items-center justify-center text-sm">
                            {u.avatarEmoji}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-[#233329] inline-flex items-center gap-1.5">
                              <span>{u.nickname}</span>
                              {u.isDemo && (
                                <span className="px-1.5 py-0.5 rounded bg-[#EEF3EC] text-[#4E6E58] text-[10px]">
                                  演示账号
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#7A887E]">@{u.username}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4C5C52]">
                        <div>{u.city}</div>
                        <div className="text-[#7D8C82] mt-0.5">{u.dietGoal}</div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#4C5C52] tabular-nums">
                        发帖 {u.postCount} / 打卡 {u.checkinCount} / 冰箱 {u.fridgeCount}
                      </td>
                      <td className="px-4 py-3.5">
                        {u.isBanned ? (
                          <div>
                            <span className="inline-block px-2 py-0.5 rounded-md bg-[#FEE2E2] text-[#991B1B] text-xs font-semibold">
                              已暂停
                            </span>
                            {u.banReason && (
                              <div className="text-[11px] text-[#8D4B46] mt-1 max-w-[180px] truncate">
                                {u.banReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-[#E6F1E9] text-[#2F5B3E] text-xs font-semibold">
                            正常
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPwdModal(u);
                              setNewPassword('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-[#D4DDD1] hover:bg-[#F3F6F1] text-xs text-[#34453B] inline-flex items-center gap-1"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>重置密码</span>
                          </button>
                          {u.isBanned ? (
                            <button
                              type="button"
                              disabled={busyId === `user:${u.id}`}
                              onClick={() => void handleUnban(u)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-50 text-white text-xs font-medium inline-flex items-center gap-1"
                            >
                              {busyId === `user:${u.id}` ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <ShieldCheck className="w-3.5 h-3.5" />
                              )}
                              <span>恢复正常</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setBanModal(u);
                                setBanReason('');
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#F5C2C0] text-[#A33630] text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>暂停使用</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 创意配方表 */}
      {subTab === 'creatives' && (
        <div className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden">
          {loading ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">正在加载创意配方…</div>
          ) : creatives.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">暂无创意配方记录</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F9FAF7] text-xs text-[#64746A] border-b border-[#E8EEE5]">
                  <tr>
                    <th className="px-5 py-3 font-medium">标题与简介</th>
                    <th className="px-4 py-3 font-medium">作者</th>
                    <th className="px-4 py-3 font-medium">分类 / 付费</th>
                    <th className="px-4 py-3 font-medium">互动</th>
                    <th className="px-5 py-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {creatives.map((item) => {
                    const rowBusy = busyId === `creative:${item.id}`;
                    const mediaKey = `creative:${item.id}`;
                    return (
                      <tr key={item.id} className="hover:bg-[#FAFBF9]">
                        <td className="px-5 py-3.5 max-w-md">
                          <div className="flex items-start gap-2.5">
                            {item.coverUrl && !brokenMedia[mediaKey] && (
                              <img
                                src={item.coverUrl}
                                alt={item.title}
                                onError={() =>
                                  setBrokenMedia((prev) => ({ ...prev, [mediaKey]: true }))
                                }
                                className="w-10 h-10 rounded-lg object-cover border border-[#DCE4D9] shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-[#233329]">{item.title}</span>
                                {item.videoUrl && (
                                  <a
                                    href={item.videoUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#EEF3EC] hover:bg-[#DCE7D8] text-[#355240] text-[11px] font-medium"
                                    title={item.videoUrl}
                                  >
                                    <Video className="w-3 h-3" />
                                    <span>外部视频</span>
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                )}
                              </div>
                              <div className="text-xs text-[#67766C] mt-0.5 line-clamp-2">
                                {item.summary}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#34453B] whitespace-nowrap">
                          {item.authorAvatar} {item.author}
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-[#F3F6F1] text-[#4E6E58] mr-1.5">
                            {item.subCategory || item.category}
                          </span>
                          {item.isPaid ? (
                            <span className="text-[#B8561F] font-semibold">
                              付费 ¥{item.price ?? 0}
                            </span>
                          ) : (
                            <span className="text-[#6B7A70]">免费</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#617066] tabular-nums whitespace-nowrap">
                          点赞 {item.likes} / 学习 {item.learners}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void handleDeleteCreative(item)}
                            className="px-2.5 py-1.5 rounded-lg hover:bg-[#FEF2F2] disabled:opacity-50 text-xs text-[#8D4B46] inline-flex items-center gap-1"
                          >
                            {rowBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>下架删除</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 时令风味表 */}
      {subTab === 'seasonal' && (
        <div className="bg-white rounded-xl border border-[#DCE4D9] overflow-hidden">
          {loading ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">正在加载时令风味…</div>
          ) : seasonal.length === 0 ? (
            <div className="py-14 text-center text-sm text-[#6B7A70]">暂无时令风味记录</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F9FAF7] text-xs text-[#64746A] border-b border-[#E8EEE5]">
                  <tr>
                    <th className="px-5 py-3 font-medium">菜品与描述</th>
                    <th className="px-4 py-3 font-medium">城市 / 季节</th>
                    <th className="px-4 py-3 font-medium">来源</th>
                    <th className="px-4 py-3 font-medium">互动</th>
                    <th className="px-5 py-3 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2EC]">
                  {seasonal.map((item) => {
                    const rowBusy = busyId === `seasonal:${item.id}`;
                    const mediaKey = `seasonal:${item.id}`;
                    return (
                      <tr key={item.id} className="hover:bg-[#FAFBF9]">
                        <td className="px-5 py-3.5 max-w-md">
                          <div className="flex items-start gap-2.5">
                            {item.imageUrl && !brokenMedia[mediaKey] && (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                onError={() =>
                                  setBrokenMedia((prev) => ({ ...prev, [mediaKey]: true }))
                                }
                                className="w-10 h-10 rounded-lg object-cover border border-[#DCE4D9] shrink-0"
                              />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-[#233329]">{item.name}</div>
                              <div className="text-xs text-[#67766C] mt-0.5 line-clamp-2">
                                {item.description}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#34453B] whitespace-nowrap">
                          {item.city} / {item.season}
                        </td>
                        <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                          {item.isOfficial ? (
                            <span className="px-2 py-0.5 rounded bg-[#E6F1E9] text-[#2F5B3E]">
                              官方收录
                            </span>
                          ) : (
                            <span className="text-[#617066]">{item.author || '用户推荐'}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#617066] tabular-nums whitespace-nowrap">
                          点赞 {item.likes} / 评论 {item.commentCount}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={rowBusy}
                            onClick={() => void handleDeleteSeasonal(item)}
                            className="px-2.5 py-1.5 rounded-lg hover:bg-[#FEF2F2] disabled:opacity-50 text-xs text-[#8D4B46] inline-flex items-center gap-1"
                          >
                            {rowBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                            <span>删除</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* 暂停账号弹窗 */}
      {banModal && (
        <div className="fixed inset-0 z-50 bg-[#1B2720]/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4D9] shadow-xl p-6">
            <h3 className="text-base font-bold text-[#233329]">暂停用户账号</h3>
            <p className="mt-1 text-xs text-[#617066]">
              账号：{banModal.nickname}（@{banModal.username}），暂停后该账号将无法登录和调用接口。
            </p>
            <form onSubmit={handleConfirmBan} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1.5">暂停原因</label>
                <input
                  type="text"
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder="例如：多次发布违规广告引流内容"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#B8423B]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBanModal(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD1] text-xs font-medium text-[#45564C]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#B8423B] hover:bg-[#9E352F] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>确认暂停</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 重置密码弹窗 */}
      {pwdModal && (
        <div className="fixed inset-0 z-50 bg-[#1B2720]/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4D9] shadow-xl p-6">
            <h3 className="text-base font-bold text-[#233329]">重置用户登录密码</h3>
            <p className="mt-1 text-xs text-[#617066]">
              账号：{pwdModal.nickname}（@{pwdModal.username}）
            </p>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1.5">
                  新密码（至少 4 位）
                </label>
                <input
                  type="text"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="请输入新密码"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPwdModal(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD1] text-xs font-medium text-[#45564C]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[#4E6E58] hover:bg-[#3F5C48] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>保存新密码</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
