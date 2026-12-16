import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Sparkles, User, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';

const CHEF_CHAR_IMG = '/assets/chef/chef_character_9a666fed.png';

export const AuthPage: React.FC = () => {
  const { login, register, loginDemo } = useApp();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || demoLoading) return;

    const cleanUser = username.trim();
    const cleanPass = password;
    if (!cleanUser) {
      setErrorMsg('请输入账号名称');
      return;
    }
    if (cleanPass.length < 4) {
      setErrorMsg('密码长度至少 4 位');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await login(cleanUser, cleanPass);
      } else {
        await register(cleanUser, cleanPass, nickname.trim() || undefined);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '操作失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    if (submitting || demoLoading) return;
    setErrorMsg(null);
    setDemoLoading(true);
    try {
      await loginDemo();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '演示账号登录失败，请确认后端服务已启动');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar px-5 py-6 pt-safe pb-safe bg-[#FAFAF6]">
      {/* 顶部柔和暖杏与鼠尾草氛围晕染 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 overflow-hidden"
        style={{
          background:
            'radial-gradient(80% 90% at 20% 0%, rgba(145, 169, 130, 0.18) 0%, transparent 70%), radial-gradient(70% 80% at 88% 8%, rgba(233, 154, 104, 0.16) 0%, transparent 68%)',
        }}
      />

      {/* 品牌欢迎区 */}
      <div className="relative z-10 pt-3 pb-5 flex flex-col items-center text-center">
        <div className="w-20 h-20 rounded-[26px] bg-[#E8EFE3] border border-[#91A982]/25 shadow-[0_10px_28px_rgba(145,169,130,0.2)] flex items-center justify-center p-2 mb-3">
          <img
            src={CHEF_CHAR_IMG}
            alt="掌饭小厨"
            draggable={false}
            className="w-full h-full object-contain select-none"
          />
        </div>
        <span className="inline-block px-3 py-0.5 rounded-full bg-[#E8EFE3] text-[#6E8760] text-[11px] font-semibold tracking-wide">
          掌饭小厨 · 你的自然系美食搭子
        </span>
        <h1 className="text-[24px] font-bold mt-2 text-[#42483F] tracking-tight leading-tight">
          发现好味道，认真过好每一餐
        </h1>
        <p className="text-[12.5px] mt-1.5 max-w-[276px] leading-relaxed text-[#8A9185]">
          冰箱余料管理、心情食谱推荐与小厨 AI 助手都会随账号独立保存。
        </p>
      </div>

      {/* 登录 / 注册主卡片 */}
      <div className="relative z-10 bg-white rounded-[26px] border border-[#E8ECE4] shadow-[0_8px_28px_rgba(66,72,63,0.06)] p-5 space-y-4">
        {/* 分段切换：登录 / 注册 */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F2F6EE] border border-[#E8EFE3]">
          {(
            [
              { id: 'login', label: '账号登录' },
              { id: 'register', label: '新用户注册' },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                }}
                className={`py-2 text-[13px] font-semibold rounded-xl transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#42483F] shadow-[0_2px_8px_rgba(66,72,63,0.07)]'
                    : 'text-[#8A9185] hover:text-[#42483F]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-[12px] font-semibold mb-1.5 text-[#5D6659]"
            >
              账号名
            </label>
            <div className="relative">
              <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#8A9185]" />
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="输入用户名（如 xiaochu）"
                className="w-full pl-10 pr-3.5 py-2.5 text-[13.5px] zf-input"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[12px] font-semibold mb-1.5 text-[#5D6659]"
            >
              密码
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#8A9185]" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 4 位字符"
                className="w-full pl-10 pr-10 py-2.5 text-[13.5px] zf-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[#8A9185] hover:text-[#42483F] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {tab === 'register' && (
            <div>
              <label
                htmlFor="auth-nickname"
                className="block text-[12px] font-semibold mb-1.5 text-[#5D6659]"
              >
                厨房昵称（选填）
              </label>
              <div className="relative">
                <Utensils className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[#8A9185]" />
                <input
                  id="auth-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={16}
                  placeholder="例如：爱吃番茄的小厨"
                  className="w-full pl-10 pr-3.5 py-2.5 text-[13.5px] zf-input"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-2xl text-[12px] font-medium bg-[#FDF1E8] text-[#B8573B] border border-[#E99A68]/35">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || demoLoading}
            className="w-full py-3 text-[14px] zf-btn-primary cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? tab === 'login'
                ? '正在进入厨房…'
                : '正在准备厨房…'
              : tab === 'login'
                ? '登录进入厨房'
                : '注册并开启厨房'}
          </button>
        </form>

        {/* 分割线 */}
        <div className="flex items-center gap-2.5 pt-1">
          <span className="h-[1px] flex-1 bg-[#E8EFE3]" />
          <span className="text-[11px] font-medium text-[#8A9185]">快速体验</span>
          <span className="h-[1px] flex-1 bg-[#E8EFE3]" />
        </div>

        <button
          type="button"
          disabled={submitting || demoLoading}
          onClick={() => void handleDemoLogin()}
          className="w-full py-2.5 text-[13px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-soft disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4 text-[#E99A68]" />
          <span>{demoLoading ? '正在进入演示厨房…' : '一键体验演示账号 (demo / 123456)'}</span>
        </button>
      </div>

      {/* 底部轻提示 */}
      <div className="relative z-10 mt-auto pt-5 text-center space-y-1">
        <p className="text-[11.5px] text-[#8A9185]">
          新注册用户将自动进入 3 步个性化口味引导
        </p>
        <p className="text-[11px] text-[#A2A99D]">
          自然清爽饮食 · 你的日常厨房小助手
        </p>
      </div>
    </div>
  );
};

export default AuthPage;
