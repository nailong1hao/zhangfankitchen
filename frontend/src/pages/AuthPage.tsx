import React, { useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Sparkles, User, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';

const CHEF_CHAR_IMG = '/assets/chef/chef_character_9a666fed.png';

export const AuthPage: React.FC = () => {
  const { login, register, loginDemo, authNotice, clearAuthNotice } = useApp();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const usernameRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const nicknameRef = useRef<HTMLInputElement | null>(null);

  const syncUsernameValue = (val: string) => {
    setUsername(val);
    if (errorMsg) setErrorMsg(null);
    if (authNotice) clearAuthNotice();
  };

  const syncPasswordValue = (val: string) => {
    setPassword(val);
    if (errorMsg) setErrorMsg(null);
    if (authNotice) clearAuthNotice();
  };

  const syncNicknameValue = (val: string) => {
    setNickname(val);
    if (errorMsg) setErrorMsg(null);
    if (authNotice) clearAuthNotice();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || demoLoading) return;

    // 优先读取实时 DOM 值，兼容安卓自动填充与手机输入法未提交组合态
    const liveUsername = usernameRef.current?.value ?? username;
    const livePassword = passwordRef.current?.value ?? password;
    const liveNickname = nicknameRef.current?.value ?? nickname;

    if (liveUsername !== username) setUsername(liveUsername);
    if (livePassword !== password) setPassword(livePassword);
    if (liveNickname !== nickname) setNickname(liveNickname);

    const cleanUser = liveUsername.trim();
    const cleanPass = livePassword;
    const cleanNickname = liveNickname.trim();
    if (!cleanUser) {
      setErrorMsg('请输入账号名称');
      return;
    }
    if (tab === 'register') {
      if (cleanUser.length < 2 || cleanUser.length > 32) {
        setErrorMsg('用户名长度需在 2-32 个字符之间');
        return;
      }
      if (/^npc_/i.test(cleanUser)) {
        setErrorMsg('该前缀为系统保留，请换一个账号名');
        return;
      }
      if (/[\s\u0000-\u001F\u007F]/.test(cleanUser)) {
        setErrorMsg('用户名不能包含空白或控制字符');
        return;
      }
      if (cleanNickname.length > 16) {
        setErrorMsg('昵称长度不能超过 16 个字符');
        return;
      }
    }
    if (cleanPass.length < 4 || cleanPass.length > 72) {
      setErrorMsg('密码长度需在 4-72 位之间');
      return;
    }

    setErrorMsg(null);
    if (authNotice) clearAuthNotice();
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await login(cleanUser, cleanPass);
      } else {
        await register(cleanUser, cleanPass, cleanNickname || undefined);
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
    if (authNotice) clearAuthNotice();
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
    <div className="relative flex-1 min-h-0 flex flex-col justify-start overflow-y-auto no-scrollbar px-5 pt-[max(env(safe-area-inset-top),36px)] pb-[max(env(safe-area-inset-bottom),24px)] bg-[#FAFAF6]">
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
      <div className="relative z-10 pt-4 pb-5 flex flex-col items-center text-center shrink-0">
        <div className="w-20 h-20 rounded-[26px] bg-[#E8EFE3] border border-[#91A982]/25 shadow-[0_10px_28px_rgba(145,169,130,0.2)] flex items-center justify-center p-2 mb-3">
          <img
            src={CHEF_CHAR_IMG}
            alt="掌饭小厨"
            draggable={false}
            className="w-full h-full object-contain select-none"
          />
        </div>
        <span className="inline-block px-3 py-0.5 rounded-full bg-[#E8EFE3] text-[#6E8760] text-[11px] font-semibold tracking-wide">
          掌饭小厨
        </span>
        <h1 className="text-[23px] font-bold mt-2 text-[#42483F] tracking-tight leading-tight">
          发现好味道，认真过好每一餐
        </h1>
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
                  if (authNotice) clearAuthNotice();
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
                ref={usernameRef}
                id="auth-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="next"
                maxLength={32}
                value={username}
                onChange={(e) => syncUsernameValue(e.target.value)}
                onInput={(e) => syncUsernameValue(e.currentTarget.value)}
                onCompositionEnd={(e) => syncUsernameValue(e.currentTarget.value)}
                onBlur={(e) => syncUsernameValue(e.currentTarget.value)}
                placeholder={tab === 'register' ? '2-32 位，不含空格' : '输入账号名'}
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
                ref={passwordRef}
                id="auth-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                enterKeyHint={tab === 'login' ? 'done' : 'next'}
                maxLength={72}
                value={password}
                onChange={(e) => syncPasswordValue(e.target.value)}
                onInput={(e) => syncPasswordValue(e.currentTarget.value)}
                onCompositionEnd={(e) => syncPasswordValue(e.currentTarget.value)}
                onBlur={(e) => syncPasswordValue(e.currentTarget.value)}
                placeholder="4-72 位字符"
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
                  ref={nicknameRef}
                  id="auth-nickname"
                  name="nickname"
                  type="text"
                  enterKeyHint="done"
                  value={nickname}
                  onChange={(e) => syncNicknameValue(e.target.value)}
                  onInput={(e) => syncNicknameValue(e.currentTarget.value)}
                  onCompositionEnd={(e) => syncNicknameValue(e.currentTarget.value)}
                  onBlur={(e) => syncNicknameValue(e.currentTarget.value)}
                  maxLength={16}
                  placeholder="最多 16 字，选填"
                  className="w-full pl-10 pr-3.5 py-2.5 text-[13.5px] zf-input"
                />
              </div>
            </div>
          )}

          {(errorMsg || authNotice) && (
            <div className="px-3.5 py-2.5 rounded-2xl text-[12px] font-medium bg-[#FDF1E8] text-[#B8573B] border border-[#E99A68]/35">
              {errorMsg || authNotice}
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
          <span>{demoLoading ? '正在进入演示厨房…' : '一键体验演示账号'}</span>
        </button>
      </div>
    </div>
  );
};

export default AuthPage;
