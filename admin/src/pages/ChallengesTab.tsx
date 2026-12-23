import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  Edit3,
  Loader2,
  Plus,
  Power,
  Send,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import { AdminApiError, adminApi } from '../api';
import type { AdminChallenge } from '../types';

interface ChallengesTabProps {
  refreshTick?: number;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onStatsChanged: () => void;
}

const ART_OPTIONS = [
  { value: 'chestnut-chicken', label: '板栗烧鸡' },
  { value: 'tomato-egg', label: '番茄炒蛋' },
  { value: 'fried-tomato-egg', label: '嫩滑炒蛋' },
  { value: 'tomato-beef-soup', label: '番茄牛腩汤' },
  { value: 'pumpkin-soup', label: '南瓜浓汤' },
  { value: 'steamed-fish', label: '清蒸鲈鱼' },
  { value: 'chicken-grain-bowl', label: '鸡胸杂粮碗' },
  { value: 'oat-egg-plate', label: '燕麦鸡蛋早餐盘' },
  { value: 'baby-steamed-egg', label: '水润蒸蛋羹' },
  { value: 'garlic-broccoli', label: '蒜蓉西蓝花' },
  { value: 'hot-sour-potato', label: '酸辣土豆丝' },
  { value: 'shrimp-salad', label: '鲜虾轻食沙拉' },
  { value: 'avocado-toast', label: '牛油果吐司' },
  { value: 'warm-noodle', label: '深夜暖胃面' },
  { value: 'fermented-rice-balls', label: '酒酿小丸子' },
  { value: 'mango-pomelo-sago', label: '杨枝甘露' },
  { value: 'osmanthus-latte', label: '桂花燕麦拿铁' },
  { value: 'caramel-pudding', label: '焦糖布丁' },
];

interface ChallengeFormState {
  title: string;
  subtitle: string;
  description: string;
  rules: string;
  author: string;
  tag: string;
  endDate: string;
  art: string;
  prizesText: string;
  isOfficial: boolean;
  status: 'active' | 'offline';
  pushNow: boolean;
  pushMessage: string;
}

const EMPTY_FORM: ChallengeFormState = {
  title: '',
  subtitle: '',
  description: '',
  rules: '带大赛话题发布你的作品照片与 1 句心得，按社区点赞与创意度综合评选。',
  author: '掌饭小厨官方',
  tag: '官方大赛',
  endDate: '2026-12-31 截止',
  art: 'chestnut-chicken',
  prizesText: '官方冠军限定徽章, 首页精选展示位, 小厨实体周边礼盒',
  isOfficial: true,
  status: 'active',
  pushNow: true,
  pushMessage: '',
};

export const ChallengesTab: React.FC<ChallengesTabProps> = ({
  refreshTick = 0,
  onNotify,
  onStatsChanged,
}) => {
  const [challenges, setChallenges] = useState<AdminChallenge[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ChallengeFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [pushTarget, setPushTarget] = useState<AdminChallenge | null>(null);
  const [pushCustomMsg, setPushCustomMsg] = useState('');
  const [pushing, setPushing] = useState(false);

  const requestIdRef = useRef(0);
  const lastRefreshTickRef = useRef(refreshTick);

  const loadChallenges = useCallback(async (silent = false) => {
    const reqId = ++requestIdRef.current;
    if (!silent) setLoading(true);
    try {
      const res = await adminApi.listChallenges();
      if (reqId !== requestIdRef.current) return;
      setChallenges(res.challenges);
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof AdminApiError && err.status === 401) return;
      if (!silent) {
        onNotify(err instanceof Error ? err.message : '加载大赛列表失败', 'error');
      }
    } finally {
      if (!silent && reqId === requestIdRef.current) setLoading(false);
    }
  }, [onNotify]);

  const loadChallengesRef = useRef(loadChallenges);
  loadChallengesRef.current = loadChallenges;

  useEffect(() => {
    void loadChallenges();
  }, [loadChallenges]);

  useEffect(() => {
    if (refreshTick > 0 && refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      void loadChallengesRef.current(true);
    }
  }, [refreshTick]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setEditorOpen(true);
  };

  const openEdit = (ch: AdminChallenge) => {
    setEditingId(ch.id);
    setForm({
      title: ch.title,
      subtitle: ch.subtitle,
      description: ch.description,
      rules: ch.rules,
      author: ch.author,
      tag: ch.tag,
      endDate: ch.endDate,
      art: ch.art,
      prizesText: ch.prizes.join(', '),
      isOfficial: ch.isOfficial,
      status: ch.status === 'offline' ? 'offline' : 'active',
      pushNow: false,
      pushMessage: '',
    });
    setEditorOpen(true);
  };

  const handleSaveChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      onNotify('请填写大赛标题', 'error');
      return;
    }
    const prizes = form.prizesText
      .split(/[，,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editingId) {
        await adminApi.updateChallenge(editingId, {
          title: form.title.trim(),
          subtitle: form.subtitle.trim(),
          description: form.description.trim(),
          rules: form.rules.trim(),
          author: form.author.trim(),
          tag: form.tag.trim(),
          endDate: form.endDate.trim(),
          art: form.art,
          prizes,
          isOfficial: form.isOfficial,
          status: form.status,
        });
        onNotify('大赛信息已保存', 'success');
      } else {
        const res = await adminApi.createChallenge({
          title: form.title.trim(),
          subtitle: form.subtitle.trim(),
          description: form.description.trim(),
          rules: form.rules.trim(),
          author: form.author.trim(),
          tag: form.tag.trim(),
          endDate: form.endDate.trim(),
          art: form.art,
          prizes,
          isOfficial: form.isOfficial,
          status: form.status,
          pushNow: form.pushNow && form.status === 'active',
          pushMessage: form.pushMessage.trim(),
        });
        onNotify(
          form.pushNow && form.status === 'active'
            ? `大赛已发布，并向 ${res.recipientCount} 位用户发送了站内推送`
            : '大赛已创建',
          'success'
        );
      }
      setEditorOpen(false);
      await loadChallenges();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '保存大赛失败', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ch: AdminChallenge) => {
    const nextStatus = ch.status === 'offline' ? 'active' : 'offline';
    setBusyId(ch.id);
    try {
      await adminApi.updateChallenge(ch.id, { status: nextStatus });
      onNotify(nextStatus === 'active' ? '大赛已恢复上线' : '大赛已下线隐藏', 'success');
      await loadChallenges();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '切换状态失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pushTarget) return;
    setPushing(true);
    try {
      const res = await adminApi.pushChallenge(pushTarget.id, pushCustomMsg.trim());
      onNotify(`已向 ${res.recipientCount} 位正常用户推送「${pushTarget.title}」通知`, 'success');
      setPushTarget(null);
      setPushCustomMsg('');
      await loadChallenges();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '大赛推送失败', 'error');
    } finally {
      setPushing(false);
    }
  };

  const handleDelete = async (ch: AdminChallenge) => {
    const ok = window.confirm(`确认删除大赛「${ch.title}」？此操作会同时清理相关参赛报名记录。`);
    if (!ok) return;
    setBusyId(ch.id);
    try {
      await adminApi.deleteChallenge(ch.id);
      onNotify('大赛已删除', 'success');
      await loadChallenges();
      onStatsChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.status === 401) return;
      onNotify(err instanceof Error ? err.message : '删除大赛失败', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-[#DCE4D9] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-[#233329]">厨艺大赛与全站推送</h3>
          <p className="mt-1 text-xs text-[#64746A]">
            发布官方厨艺大赛后，App 端挑战页会立即展示；点击推送可将大赛通知直达所有活跃用户的消息列表。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-[#D97338] hover:bg-[#C2622B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>发布新大赛</span>
        </button>
      </div>

      {loading && challenges.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE4D9] py-16 text-center text-sm text-[#6B7A70]">
          正在加载大赛数据…
        </div>
      ) : challenges.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#DCE4D9] py-16 text-center text-sm text-[#6B7A70]">
          还没有任何厨艺大赛，点击右上角「发布新大赛」创建首期活动。
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {challenges.map((ch) => {
            const isOffline = ch.status === 'offline';
            const isBusy = busyId === ch.id;
            return (
              <article
                key={ch.id}
                className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  isOffline ? 'border-[#E5E9E3] opacity-75' : 'border-[#DCE4D9]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                            isOffline
                              ? 'bg-[#ECEFED] text-[#64746A]'
                              : 'bg-[#E6F1E9] text-[#2F5B3E]'
                          }`}
                        >
                          {isOffline ? '已下线' : '进行中'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                            ch.isOfficial
                              ? 'bg-[#FDF1E8] text-[#B8561F]'
                              : 'bg-[#F3F6F1] text-[#4E6E58]'
                          }`}
                        >
                          {ch.isOfficial ? '官方主办' : '厨友发起'}
                        </span>
                        <span className="text-xs text-[#7A887E]">{ch.tag}</span>
                      </div>
                      <h4 className="text-base font-bold text-[#233329]">{ch.title}</h4>
                      <p className="text-xs text-[#617066]">{ch.subtitle}</p>
                    </div>
                    <Trophy className="w-5 h-5 text-[#D97338] shrink-0 mt-1" />
                  </div>

                  <p className="text-xs text-[#4C5C52] leading-relaxed line-clamp-3">
                    {ch.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#617066] pt-1">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-[#4E6E58]" />
                      参与 {ch.participants} 人
                    </span>
                    <span className="tabular-nums">关联作品 {ch.postCount ?? 0} 篇</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#6D7C72]" />
                      {ch.endDate}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <BellRing className="w-3.5 h-3.5 text-[#D97338]" />
                      已推送 {ch.pushCount ?? 0} 次
                      {ch.pushedAt ? `（${ch.pushedAt}）` : ''}
                    </span>
                  </div>

                  {ch.prizes.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {ch.prizes.map((p, idx) => (
                        <span
                          key={`${ch.id}-p-${idx}`}
                          className="px-2 py-0.5 rounded-md bg-[#FAF8F2] border border-[#EAE2D0] text-[#7A5928] text-[11px]"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#EEF2EC] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={isOffline || isBusy}
                    onClick={() => {
                      setPushTarget(ch);
                      setPushCustomMsg('');
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-[#D97338] hover:bg-[#C2622B] disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>推送给全员</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEdit(ch)}
                      className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] hover:bg-[#F3F6F1] text-xs font-medium text-[#34453B] inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>编辑</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleStatus(ch)}
                      className="px-3 py-1.5 rounded-lg border border-[#D4DDD1] hover:bg-[#F3F6F1] text-xs font-medium text-[#34453B] inline-flex items-center gap-1"
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{isOffline ? '重新上线' : '下线'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(ch)}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-[#FEF2F2] text-xs text-[#8D4B46] inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* 发布/编辑大赛弹窗 */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-[#1B2720]/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#DCE4D9] shadow-xl p-6 my-8">
            <h3 className="text-lg font-bold text-[#233329]">
              {editingId ? '编辑大赛信息' : '发布新厨艺大赛'}
            </h3>
            <form onSubmit={handleSaveChallenge} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">
                    大赛标题 *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="例如：冬日暖锅一锅出挑战赛"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">副标题</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={form.subtitle}
                    onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
                    placeholder="例如：20 分钟搞定热气腾腾的暖胃晚餐"
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1">大赛介绍</label>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="说明活动背景、主题氛围与鼓励新手参与的亮点"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1">参赛规则</label>
                <textarea
                  rows={2}
                  maxLength={800}
                  value={form.rules}
                  onChange={(e) => setForm((f) => ({ ...f, rules: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">主办方名称</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={form.author}
                    onChange={(e) => setForm((f) => ({ ...f, author: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">活动标签</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={form.tag}
                    onChange={(e) => setForm((f) => ({ ...f, tag: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">截止说明</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={form.endDate}
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">封面美食图样</label>
                  <select
                    value={form.art}
                    onChange={(e) => setForm((f) => ({ ...f, art: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm bg-white focus:outline-none focus:border-[#4E6E58]"
                  >
                    {!ART_OPTIONS.some((opt) => opt.value === form.art) && form.art && (
                      <option value={form.art}>{form.art}</option>
                    )}
                    {ART_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#34453B] mb-1">
                    奖项设置（逗号分隔）
                  </label>
                  <input
                    type="text"
                    value={form.prizesText}
                    onChange={(e) => setForm((f) => ({ ...f, prizesText: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#4E6E58]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-[#34453B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isOfficial}
                    onChange={(e) => setForm((f) => ({ ...f, isOfficial: e.target.checked }))}
                    className="rounded border-[#C5D1C1]"
                  />
                  <span>标记为官方主办大赛</span>
                </label>

                <label className="inline-flex items-center gap-2 text-xs text-[#34453B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.status === 'active'}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, status: e.target.checked ? 'active' : 'offline' }))
                    }
                    className="rounded border-[#C5D1C1]"
                  />
                  <span>立即在 App 端上线展示</span>
                </label>
              </div>

              {!editingId && form.status === 'active' && (
                <div className="rounded-xl bg-[#FFF9F2] border border-[#EC834A]/40 p-4 space-y-2.5">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#9E4B19] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.pushNow}
                      onChange={(e) => setForm((f) => ({ ...f, pushNow: e.target.checked }))}
                    />
                    <span>发布同时立即推送站内通知给全站用户</span>
                  </label>
                  {form.pushNow && (
                    <input
                      type="text"
                      maxLength={140}
                      value={form.pushMessage}
                      onChange={(e) => setForm((f) => ({ ...f, pushMessage: e.target.value }))}
                      placeholder="选填：自定义推送附言（留空则自动使用大赛副标题）"
                      className="w-full px-3 py-2 rounded-lg border border-[#E7C6AC] bg-white text-xs text-[#233329] focus:outline-none focus:border-[#D97338]"
                    />
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD1] text-xs font-medium text-[#45564C] hover:bg-[#F3F6F1]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {editingId
                      ? '保存修改'
                      : form.pushNow && form.status === 'active'
                        ? '发布并推送全员'
                        : '发布大赛'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 单独大赛推送弹窗 */}
      {pushTarget && (
        <div className="fixed inset-0 z-50 bg-[#1B2720]/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#DCE4D9] shadow-xl p-6">
            <h3 className="text-base font-bold text-[#233329]">推送大赛通知给全站用户</h3>
            <p className="mt-1 text-xs text-[#617066]">
              目标大赛：{pushTarget.title}
            </p>
            <form onSubmit={handleConfirmPush} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#34453B] mb-1.5">
                  补充推送文案（选填）
                </label>
                <textarea
                  rows={3}
                  value={pushCustomMsg}
                  onChange={(e) => setPushCustomMsg(e.target.value)}
                  placeholder="例如：距离截稿还剩最后 3 天，快来晒出你的拿手菜赢限定徽章！"
                  className="w-full px-3 py-2 rounded-xl border border-[#D4DDD1] text-sm focus:outline-none focus:border-[#D97338]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPushTarget(null)}
                  className="px-4 py-2 rounded-lg border border-[#D4DDD1] text-xs font-medium text-[#45564C]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={pushing}
                  className="px-4 py-2 rounded-lg bg-[#D97338] hover:bg-[#C2622B] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {pushing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>立即推送全员</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
