import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Sparkles, User, Utensils } from 'lucide-react';
import { ChefMascot } from '../components/FoodArt';
import { useApp } from '../context/AppContext';

export const AuthPage: React.FC = () => {
  const { login, register, loginDemo, uiStyleId } = useApp();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isModern = uiStyleId === 'modern';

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
    <div
      className="flex-1 min-h-0 flex flex-col overflow-y-auto no-scrollbar px-5 py-6 pt-safe pb-safe"
      style={{ backgroundColor: 'var(--bg-page)' }}
    >
      {/* 顶部品牌区 */}
      <div className="pt-2 pb-5 flex flex-col items-center text-center">
        <div
          className="w-16 h-16 flex items-center justify-center mb-3"
          style={{
            backgroundColor: isModern ? 'var(--glass-bg-strong, var(--bg-card))' : 'var(--bg-card)',
            border: 'var(--border-w) solid var(--border-strong)',
            borderRadius: 'var(--r-card)',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <ChefMascot mood="happy" size={46} />
        </div>
        <div className="zf-eyebrow tracking-[0.18em]">ZHANGFAN KITCHEN · 掌饭小厨</div>
        <h1 className="text-[22px] font-bold mt-1 zf-display" style={{ color: 'var(--text-primary)' }}>
          欢迎回到专属小厨房
        </h1>
        <p className="text-[12px] mt-1 max-w-[270px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          冰箱余料、专属口味与小厨 AI 搭子已同步至云端 SQLite，多账号独立隔离保存。
        </p>
      </div>

      {/* 登录 / 注册主卡片 */}
      <div
        className="zf-card p-5 space-y-4"
        style={
          isModern
            ? {
                backgroundColor: 'var(--glass-bg-strong, var(--bg-card))',
                backdropFilter: 'blur(var(--glass-blur, 18px)) saturate(170%)',
                borderColor: 'var(--glass-border, var(--border))',
              }
            : undefined
        }
      >
        {/* 分段切换：登录 / 注册 */}
        <div
          className="grid grid-cols-2 p-0.5"
          style={{
            backgroundColor: 'var(--bg-soft)',
            border: 'var(--border-w) solid var(--border)',
            borderRadius: 'var(--r-btn)',
          }}
        >
          {(
            [
              { id: 'login', label: '登录' },
              { id: 'register', label: '注册' },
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
                className="py-2 text-[13px] font-semibold transition-all cursor-pointer"
                style={{
                  borderRadius: 'var(--r-chip)',
                  backgroundColor: active ? 'var(--bg-card)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <div>
            <label
              htmlFor="auth-username"
              className="block text-[11.5px] font-semibold mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              账号名
            </label>
            <div className="relative">
              <User
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                id="auth-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="输入用户名（如 xiaochu）"
                className="w-full pl-9 pr-3 py-2.5 text-[13px] zf-input"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-[11.5px] font-semibold mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              密码
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="至少 4 位字符"
                className="w-full pl-9 pr-10 py-2.5 text-[13px] zf-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {tab === 'register' && (
            <div>
              <label
                htmlFor="auth-nickname"
                className="block text-[11.5px] font-semibold mb-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                厨房昵称（选填）
              </label>
              <div className="relative">
                <Utensils
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  id="auth-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={16}
                  placeholder="例如：爱吃番茄的小厨"
                  className="w-full pl-9 pr-3 py-2.5 text-[13px] zf-input"
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              className="px-3 py-2 text-[12px] font-medium"
              style={{
                borderRadius: 'var(--r-btn)',
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
                border: '1px solid var(--danger)',
              }}
            >
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || demoLoading}
            className="w-full py-2.5 text-[13.5px] zf-btn-primary cursor-pointer disabled:opacity-60"
          >
            {submitting
              ? tab === 'login'
                ? '正在登录…'
                : '正在创建厨房…'
              : tab === 'login'
                ? '登录进入厨房'
                : '注册并开始体验'}
          </button>
        </form>

        {/* 分割线 */}
        <div className="flex items-center gap-2.5 pt-1">
          <span className="h-[1px] flex-1" style={{ backgroundColor: 'var(--border)' }} />
          <span className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
            快速演示入口
          </span>
          <span className="h-[1px] flex-1" style={{ backgroundColor: 'var(--border)' }} />
        </div>

        <button
          type="button"
          disabled={submitting || demoLoading}
          onClick={() => void handleDemoLogin()}
          className="w-full py-2.5 text-[12.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer zf-btn-secondary disabled:opacity-60"
        >
          <Sparkles className="w-4 h-4" style={{ color: 'var(--brand)' }} />
          <span>{demoLoading ? '正在进入演示厨房…' : '一键演示账号登录 (demo / 123456)'}</span>
        </button>
      </div>

      {/* 底部提示 */}
      <div className="mt-auto pt-5 text-center space-y-1">
        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          新注册用户将自动进入 4 步个性化口味引导
        </p>
        <p className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
          内置 GLM 小厨 AI 路由与后端 SQLite 实时同步
        </p>
      </div>
    </div>
  );
};

export default AuthPage;
