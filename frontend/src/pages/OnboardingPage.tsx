import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Check,
  ChevronLeft,
  Coffee,
  Flame,
  HeartHandshake,
  Minus,
  Plus,
  Sparkles,
  Sprout,
  Users,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DISLIKE_OPTIONS, PERSONA_OPTIONS } from '../data/mockData';
import type { CookingPersona, DietGoal, SaltLevel, SpiceLevel } from '../types';

const CHEF_CHAR_IMG = '/assets/chef/chef_character_9a666fed.png';

const SPICE_OPTIONS: Array<{ value: SpiceLevel; hint: string }> = [
  { value: '不辣', hint: '原汁原味' },
  { value: '微辣', hint: '轻盈提香' },
  { value: '中辣', hint: '家常过瘾' },
  { value: '特辣', hint: '酣畅解馋' },
  { value: '爆辣', hint: '川渝重辣' },
];

const SALT_OPTIONS: Array<{ value: SaltLevel; desc: string }> = [
  { value: '清淡', desc: '少盐原味，轻盈无负担' },
  { value: '适中', desc: '经典家常，咸鲜平衡' },
  { value: '浓郁', desc: '酱香醇厚，下饭首选' },
];

const DIET_GOAL_OPTIONS: Array<{ value: DietGoal; badge: string; desc: string }> = [
  { value: '正常均衡', badge: '均衡时令', desc: '三餐均衡，顺应时令' },
  { value: '减脂轻食', badge: '温和控卡', desc: '轻盈饱腹，高纤低负担' },
  { value: '增肌高蛋白', badge: '优质蛋白', desc: '营养充能，恢复塑形' },
  { value: '重口解馋', badge: '烟火治愈', desc: '地道下饭，治愈味蕾' },
];

const PERSONA_ICONS: Record<CookingPersona, React.ReactNode> = {
  novice: <Sprout size={18} strokeWidth={1.9} />,
  mom: <HeartHandshake size={18} strokeWidth={1.9} />,
  homecook: <UtensilsCrossed size={18} strokeWidth={1.9} />,
  fitness: <Activity size={18} strokeWidth={1.9} />,
  occasional: <Coffee size={18} strokeWidth={1.9} />,
};

const TOTAL_STEPS = 3;

export const OnboardingPage: React.FC = () => {
  const { profile, completeOnboarding } = useApp();

  const [step, setStep] = useState<number>(1);
  const [persona, setPersona] = useState<CookingPersona>(profile.persona);
  const [spiceLevel, setSpiceLevel] = useState<SpiceLevel>(profile.spiceLevel);
  const [saltLevel, setSaltLevel] = useState<SaltLevel>(profile.saltLevel);
  const [dietGoal, setDietGoal] = useState<DietGoal>(profile.dietGoal);
  const [dislikes, setDislikes] = useState<string[]>(profile.dislikes);
  const [defaultServings, setDefaultServings] = useState<number>(profile.defaultServings);
  const [nickname, setNickname] = useState<string>(profile.nickname);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const selectedPersonaObj = useMemo(
    () => PERSONA_OPTIONS.find((p) => p.id === persona) ?? PERSONA_OPTIONS[0],
    [persona]
  );

  const spiceIndex = SPICE_OPTIONS.findIndex((o) => o.value === spiceLevel);

  const toggleDislike = (item: string) => {
    setDislikes((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleFinish = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding({
        persona,
        spiceLevel,
        saltLevel,
        dietGoal,
        dislikes,
        defaultServings,
        nickname: nickname.trim().slice(0, 16) || '掌饭小萌新',
      });
    } catch {
      // AppContext 已提示错误并回滚路由
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkip = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await completeOnboarding({
        persona,
        spiceLevel,
        saltLevel,
        dietGoal,
        dislikes,
        defaultServings,
      });
    } catch {
      // AppContext 已提示错误并回滚路由
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#FAFAF6]">
      {/* 顶部进度条与跳过 */}
      <header className="pt-safe px-5 pb-3.5 shrink-0 bg-[#FAFAF6]/95 backdrop-blur-md border-b border-[#E8EFE3]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#6E8760] text-[11px] font-semibold">
              掌饭小厨
            </span>
            <span className="text-[12px] zf-num font-semibold text-[#6E8760]">
              第 {step} / {TOTAL_STEPS} 步
            </span>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSkip()}
            className="px-3 py-1 rounded-full bg-[#F2F6EE] hover:bg-[#E8EFE3] text-[#687063] text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-60"
          >
            先逛逛
          </button>
        </div>

        {/* 3 段柔和进度条 */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-1.5 rounded-full overflow-hidden bg-[#E8EFE3]">
              <div
                className="h-full rounded-full transition-all duration-300 bg-[#91A982]"
                style={{ width: idx <= step ? '100%' : '0%' }}
              />
            </div>
          ))}
        </div>
      </header>

      {/* 主内容滚动区 */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 py-4 pb-6">
        {/* STEP 1: 下厨身份与场景 */}
        {step === 1 && (
          <div key="step-1" className="animate-zf-pop space-y-4">
            <div className="zf-card-sage p-4 flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-white/85 border border-[#91A982]/20 p-1.5 flex items-center justify-center shrink-0">
                <img
                  src={CHEF_CHAR_IMG}
                  alt="掌饭小厨"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#6E8760]">步骤一</div>
                <h1 className="text-[19px] font-bold text-[#42483F] leading-snug mt-0.5">
                  平时你是什么下厨角色？
                </h1>
              </div>
            </div>

            <div className="space-y-2.5">
              {PERSONA_OPTIONS.map((opt) => {
                const isSelected = persona === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPersona(opt.id)}
                    className={`w-full text-left p-4 rounded-[22px] transition-all duration-150 cursor-pointer border ${
                      isSelected
                        ? 'bg-white border-[#91A982] shadow-[0_6px_20px_rgba(145,169,130,0.16)] ring-2 ring-[#91A982]/20'
                        : 'bg-white border-[#E8ECE4] hover:border-[#91A982]/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#91A982] text-white'
                            : 'bg-[#E8EFE3] text-[#5B7350]'
                        }`}
                      >
                        {PERSONA_ICONS[opt.id]}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[15px] font-bold text-[#42483F] truncate">
                              {opt.label}
                            </span>
                            <span
                              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                isSelected
                                  ? 'bg-[#FDF1E8] text-[#B86839]'
                                  : 'bg-[#F2F6EE] text-[#6E8760]'
                              }`}
                            >
                              {opt.badge}
                            </span>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                              isSelected
                                ? 'bg-[#91A982] border-[#91A982] text-white'
                                : 'border-[#CFD9C8] bg-transparent'
                            }`}
                          >
                            {isSelected && <Check size={11} strokeWidth={3} />}
                          </span>
                        </div>

                        <p className="text-[12px] text-[#687063] mt-1 leading-relaxed">
                          {opt.description}
                        </p>

                        <div className="mt-2 pt-1.5 border-t border-[#F0F3EC] text-[11px] text-[#8A9185]">
                          贴心适配 · <span className="text-[#6E8760]">{opt.painPoint}</span>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* STEP 2: 个性化口味偏好 */}
        {step === 2 && (
          <div key="step-2" className="animate-zf-pop space-y-4">
            <div className="px-1">
              <span className="text-[11px] font-semibold text-[#6E8760]">步骤二</span>
              <h1 className="text-[20px] font-bold text-[#42483F] mt-0.5">
                设定你的专属口味偏好
              </h1>
            </div>

            {/* 辣度 */}
            <section className="zf-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Flame size={16} className="text-[#E99A68]" />
                  <span className="text-[13.5px] font-bold text-[#42483F]">辣度偏好</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FDF1E8] text-[#B86839] text-[11px] font-semibold zf-num">
                  {spiceLevel} · {SPICE_OPTIONS[spiceIndex]?.hint}
                </span>
              </div>

              <input
                type="range"
                min={0}
                max={SPICE_OPTIONS.length - 1}
                step={1}
                value={spiceIndex >= 0 ? spiceIndex : 1}
                onChange={(e) => setSpiceLevel(SPICE_OPTIONS[Number(e.target.value)].value)}
                className="w-full accent-[#91A982] cursor-pointer"
                aria-label="选择辣度"
              />

              <div className="grid grid-cols-5 gap-1.5">
                {SPICE_OPTIONS.map((opt) => {
                  const active = spiceLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSpiceLevel(opt.value)}
                      className={`py-1.5 text-[12px] font-semibold justify-center cursor-pointer ${
                        active ? 'zf-chip-active' : 'zf-chip'
                      }`}
                    >
                      {opt.value}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 咸淡偏好 */}
            <section className="zf-card p-4 space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Utensils size={15} className="text-[#91A982]" />
                <span className="text-[13.5px] font-bold text-[#42483F]">咸淡口味</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SALT_OPTIONS.map((opt) => {
                  const active = saltLevel === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSaltLevel(opt.value)}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer border ${
                        active
                          ? 'bg-[#E8EFE3] border-[#91A982]'
                          : 'bg-[#FAFAF6] border-[#E8ECE4] hover:border-[#91A982]/40'
                      }`}
                    >
                      <div
                        className={`text-[13px] font-bold ${
                          active ? 'text-[#42483F]' : 'text-[#5D6659]'
                        }`}
                      >
                        {opt.value}
                      </div>
                      <div className="text-[10.5px] text-[#8A9185] mt-0.5 leading-snug">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 饮食目标 */}
            <section className="zf-card p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[13.5px] font-bold text-[#42483F]">近期饮食目标</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {DIET_GOAL_OPTIONS.map((opt) => {
                  const active = dietGoal === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDietGoal(opt.value)}
                      className={`p-3 rounded-2xl text-left transition-all cursor-pointer border ${
                        active
                          ? 'bg-[#E8EFE3] border-[#91A982]'
                          : 'bg-[#FAFAF6] border-[#E8ECE4] hover:border-[#91A982]/40'
                      }`}
                    >
                      <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/85 text-[#6E8760]">
                        {opt.badge}
                      </span>
                      <div className="text-[13.5px] font-bold text-[#42483F] mt-1.5">
                        {opt.value}
                      </div>
                      <div className="text-[10.5px] text-[#8A9185] mt-0.5 truncate">
                        {opt.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 忌口与用餐人数 */}
            <section className="zf-card p-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13.5px] font-bold text-[#42483F]">常见忌口（多选）</span>
                  <span className="text-[11px] zf-num text-[#8A9185]">已选 {dislikes.length} 项</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {DISLIKE_OPTIONS.map((item) => {
                    const active = dislikes.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleDislike(item)}
                        className={`px-3 py-1.5 text-[12px] font-medium cursor-pointer ${
                          active ? 'zf-chip-active' : 'zf-chip'
                        }`}
                      >
                        {active ? `避开 ${item}` : item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3.5 border-t border-[#E8EFE3] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-[#E8EFE3] text-[#6E8760] flex items-center justify-center">
                    <Users size={16} />
                  </span>
                  <div>
                    <div className="text-[13.5px] font-bold text-[#42483F]">默认用餐人数</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setDefaultServings((v) => Math.max(1, v - 1))}
                    disabled={defaultServings <= 1}
                    className="w-8 h-8 rounded-full bg-[#F2F6EE] hover:bg-[#E8EFE3] text-[#42483F] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="减少人数"
                  >
                    <Minus size={14} />
                  </button>
                  <span className="w-11 text-center text-[14px] font-bold zf-num text-[#42483F]">
                    {defaultServings} 人
                  </span>
                  <button
                    type="button"
                    onClick={() => setDefaultServings((v) => Math.min(6, v + 1))}
                    disabled={defaultServings >= 6}
                    className="w-8 h-8 rounded-full bg-[#F2F6EE] hover:bg-[#E8EFE3] text-[#42483F] flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    aria-label="增加人数"
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* STEP 3: 专属厨房生成完成页 */}
        {step === 3 && (
          <div key="step-3" className="animate-zf-pop space-y-4">
            <div className="zf-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#6E8760] text-[11px] font-semibold">
                    <Sparkles className="w-3 h-3 text-[#E99A68]" />
                    专属厨房已就绪
                  </span>
                  <h1 className="text-[21px] font-bold text-[#42483F] leading-snug mt-2">
                    {nickname.trim() || '掌饭小萌新'} 的小厨房
                  </h1>
                </div>
                <div className="w-16 h-16 rounded-2xl bg-[#E8EFE3] border border-[#91A982]/25 p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src={CHEF_CHAR_IMG}
                    alt="掌饭小厨"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#E8EFE3]">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-[12px] font-semibold text-[#5D6659]">
                    给你的厨房取个昵称
                  </label>
                  <span className="text-[11px] text-[#8A9185] zf-num">{nickname.length}/16</span>
                </div>
                <input
                  type="text"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength={16}
                  placeholder="输入你的厨房昵称（最多 16 个字符）"
                  className="zf-input w-full px-3.5 py-2.5 text-[13.5px] font-medium"
                />
              </div>
            </div>

            {/* 定制档案总览 */}
            <div className="zf-card overflow-hidden">
              <div className="px-4 py-2.5 bg-[#E8EFE3]/65 border-b border-[#E8EFE3] flex items-center justify-between">
                <span className="text-[12.5px] font-bold text-[#42483F]">口味档案摘要</span>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-[11.5px] font-semibold text-[#6E8760] hover:underline cursor-pointer"
                >
                  重新调整
                </button>
              </div>

              <div className="grid grid-cols-2 divide-x divide-y divide-[#EFF3EB]">
                <div className="p-3.5">
                  <div className="text-[10.5px] text-[#8A9185]">下厨身份</div>
                  <div className="text-[13.5px] font-bold text-[#42483F] mt-1">
                    {selectedPersonaObj.label}
                  </div>
                  <div className="text-[10.5px] text-[#6E8760] mt-0.5">
                    {selectedPersonaObj.badge}
                  </div>
                </div>

                <div className="p-3.5">
                  <div className="text-[10.5px] text-[#8A9185]">份量与目标</div>
                  <div className="text-[13.5px] font-bold text-[#42483F] mt-1 zf-num">
                    {defaultServings} 人份 · {dietGoal}
                  </div>
                  <div className="text-[10.5px] text-[#8A9185] mt-0.5">
                    {spiceLevel} / {saltLevel}
                  </div>
                </div>
              </div>

              <div className="px-4 py-2.5 border-t border-[#EFF3EB] text-[11.5px] flex items-center justify-between gap-2 text-[#687063]">
                <span className="shrink-0 font-semibold text-[#42483F]">避开忌口</span>
                <span className="truncate">
                  {dislikes.length > 0 ? dislikes.join('、') : '不挑食，全部接受'}
                </span>
              </div>
            </div>

            {/* 核心体验清单 */}
            <div className="zf-card-warm p-4 space-y-2.5">
              <div className="text-[12px] font-bold text-[#A45D41]">已为你开启的贴心能力</div>
              {[
                '调料勺子图示 + 克重双标注，告别“少许盐、适量油”',
                '今日心情与健身一日食谱双模式，快速解决吃什么',
                '冰箱临期食材预警与趣味配菜台，零浪费下厨',
              ].map((text, index) => (
                <div key={text} className="flex items-start gap-2.5 text-[12px] text-[#42483F]">
                  <span className="w-5 h-5 rounded-full bg-white text-[#E99A68] text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    {index + 1}
                  </span>
                  <span className="leading-snug">{text}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 底部操作栏 */}
      <footer className="px-5 pt-3 pb-safe shrink-0 bg-[#FAFAF6]/95 backdrop-blur-md border-t border-[#E8EFE3] flex items-center gap-3">
        {step > 1 && (
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="zf-btn-soft h-11 px-4 text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ChevronLeft size={16} />
            上一步
          </button>
        )}

        {step < TOTAL_STEPS ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(TOTAL_STEPS, s + 1))}
            className="zf-btn-primary flex-1 h-11 text-[14px] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            下一步
            <ArrowRight size={15} />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleFinish()}
            className="zf-btn-primary flex-1 h-11 text-[14px] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {submitting ? '正在开启厨房…' : '开启掌饭小厨'}
            <ArrowRight size={15} />
          </button>
        )}
      </footer>
    </div>
  );
};

export default OnboardingPage;
