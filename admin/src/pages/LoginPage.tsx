import React, { useState } from 'react';
import { ChefHat, Loader2, Lock, ShieldCheck, User } from 'lucide-react';
import { adminApi, setAdminToken } from '../api';
import type { AdminUser } from '../types';

interface LoginPageProps {
  onLoggedIn: (admin: AdminUser) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoggedIn }) => {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('请填写管理员账号和密码');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await adminApi.login(username.trim(), password);
      setAdminToken(res.token);
      onLoggedIn(res.admin);
    } catch (err) {
      setError(err instanceof Error ? err.message : '登录失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F8F4] flex items-center justify-center p-6">
      <div className="w-full max-w-[920px] bg-white rounded-2xl border border-[#DCE4D9] shadow-[0_18px_50px_rgba(35,51,41,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        <div className="md:col-span-5 bg-[#233329] text-[#F4F7F2] p-8 md:p-10 flex flex-col justify-between gap-8">
          <div>
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg bg-white/10 text-[#DCE7D8] text-xs font-medium">
              <ChefHat className="w-4 h-4 text-[#EC834A]" />
              <span>掌饭小厨 · 后台管理</span>
            </div>
            <h1 className="mt-6 text-2xl font-bold tracking-tight leading-snug">
              运营与内容安全控制台
            </h1>
            <p className="mt-3 text-sm text-[#B8C7BC] leading-relaxed">
              面向管理员提供社区作品与评论审查、Haiku 5.5 自动审核复核、官方美食大赛发布推送及全站用户治理。
            </p>
          </div>

          <div className="space-y-3 border-t border-white/10 pt-6 text-xs text-[#C8D6CC]">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#93B89C] shrink-0 mt-0.5" />
              <span>社区发帖与评论实行先审后发，自动接入 claude-haiku-5-5 安全复核</span>
            </div>
            <div className="flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#EC834A] shrink-0 mt-0.5" />
              <span>管理员会话与 App 普通账号体系隔离，所有关键操作自动记录审计日志</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 p-8 md:p-10 flex flex-col justify-center">
          <div className="mb-7">
            <h2 className="text-xl font-bold text-[#233329]">管理员登录</h2>
            <p className="mt-1.5 text-sm text-[#617066]">
              使用服务端配置的管理员凭据进入后台
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-sm font-medium text-[#34453B] mb-1.5"
              >
                管理员账号
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#7D8C82] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="请输入管理员账号"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#D4DDD1] bg-[#FAFBF9] text-sm text-[#233329] focus:outline-none focus:border-[#4E6E58] focus:bg-white transition-colors"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-[#34453B] mb-1.5"
              >
                管理员密码
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#7D8C82] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入管理员密码"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#D4DDD1] bg-[#FAFBF9] text-sm text-[#233329] focus:outline-none focus:border-[#4E6E58] focus:bg-white transition-colors"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#F5C2C0] px-3.5 py-2.5 text-xs text-[#A33630]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-xl bg-[#4E6E58] hover:bg-[#3F5C48] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{submitting ? '正在验证身份…' : '登录管理后台'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#E8EEE5] flex items-center justify-between text-xs text-[#7A887E]">
            <span>需要返回主应用体验？</span>
            <a
              href="../"
              className="text-[#4E6E58] hover:text-[#233329] font-medium underline underline-offset-4"
            >
              打开掌饭小厨主站
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
