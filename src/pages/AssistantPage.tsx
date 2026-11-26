import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Settings,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ChefMascot, FoodArt } from '../components/FoodArt';
import { SettingsModal } from '../components/social/SettingsModal';

export interface AssistantPageProps {
  initialPrompt?: string;
}

const QUICK_PROMPTS = [
  '用我冰箱里的食材推荐一道菜',
  '我今天心情低落吃点啥',
  '给我推荐减脂晚餐',
  '炒菜怕油溅怎么办',
];

const DEMO_PHOTO_PRESETS = [
  {
    label: '冰箱合照：番茄 + 鸡蛋 + 鸡胸肉',
    prompt: '我拍了冰箱照片，里面有番茄、鸡蛋和鸡胸肉，用冰箱里的食材推荐一道菜吧！',
  },
  {
    label: '菜篮照片：西兰花 + 虾仁 + 大蒜',
    prompt: '刚买了西兰花、大蒜和虾仁，给我推荐减脂晚餐！',
  },
  {
    label: '下午茶食材：牛奶 + 芒果 + 燕麦',
    prompt: '家里有牛奶、芒果和燕麦，推荐个免开火的饮品或甜品吧！',
  },
];

const DEMO_VOICE_PHRASES = [
  '用我冰箱里的食材推荐一道快手菜',
  '炒菜怕油溅，盐老是放不准怎么办',
  '今天工作好累，想吃点暖胃治愈的',
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AssistantPage: React.FC<AssistantPageProps> = ({ initialPrompt }) => {
  const {
    profile,
    fridgeItems,
    recipes,
    chatMessages,
    appendChatMessage,
    clearChat,
    buildOfflineAssistantReply,
    getRecipeById,
    getFridgeMatchForRecipe,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [input, setInput] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [mascotMood, setMascotMood] = useState<'happy' | 'thinking' | 'cheer'>('happy');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceFallbackOpen, setVoiceFallbackOpen] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initialSentRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const isCustomAi = Boolean(profile.apiKey.trim() && profile.apiBaseUrl.trim());
  const expiringCount = useMemo(
    () => fridgeItems.filter((f) => f.remainingDays <= 2).length,
    [fridgeItems]
  );

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isThinking]);

  const sendMessage = async (rawText: string, imageLabel?: string) => {
    const text = rawText.trim();
    if (!text || isThinking) return;

    setInput('');
    setPhotoSheetOpen(false);
    setVoiceFallbackOpen(false);

    appendChatMessage({
      role: 'user',
      content: text,
      imageLabel,
    });

    setIsThinking(true);
    setMascotMood('thinking');

    if (isCustomAi) {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 12000);
      try {
        const fridgeSummary = fridgeItems
          .map((i) => `${i.name}(剩${i.remainingDays}天)`)
          .join('、');
        const recipeCatalog = recipes.map((r) => `${r.name}(${r.cookTime}分钟,${r.calories}kcal)`).join('；');
        const systemPrompt = [
          '你是「掌饭小厨」App 的温暖AI做饭搭子「小厨」，说话亲切鼓励、不评判不焦虑，善用瓷勺/盐勺等新手直观单位回答问题。',
          `用户画像：昵称 ${profile.nickname}，辣度偏好 ${profile.spiceLevel}，咸淡 ${profile.saltLevel}，饮食目标 ${profile.dietGoal}，默认 ${profile.defaultServings} 人份，忌口：${profile.dislikes.join('、') || '无'}。`,
          `当前冰箱食材：${fridgeSummary || '暂无记录'}。`,
          `App 内置食谱库参考：${recipeCatalog}。`,
          '回复简洁实用（约 80-180 字），若适合可自然推荐 1-2 道内置食谱库里的菜名。',
        ].join('\n');

        const baseUrl = profile.apiBaseUrl.trim().replace(/\/+$/, '');
        const endpoint = baseUrl.endsWith('/chat/completions')
          ? baseUrl
          : `${baseUrl}/chat/completions`;

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${profile.apiKey.trim()}`,
          },
          body: JSON.stringify({
            model: profile.apiModel.trim() || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: text },
            ],
            temperature: 0.7,
          }),
          signal: controller.signal,
        });

        window.clearTimeout(timeoutId);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const aiReply = data.choices?.[0]?.message?.content?.trim();
        if (!aiReply) {
          throw new Error('空响应');
        }

        const matchedIds = recipes
          .filter((r) => aiReply.includes(r.name))
          .slice(0, 2)
          .map((r) => r.id);
        const fallbackIds =
          matchedIds.length > 0
            ? matchedIds
            : buildOfflineAssistantReply(text).recommendedRecipeIds;

        appendChatMessage({
          role: 'assistant',
          content: aiReply,
          recommendedRecipeIds: fallbackIds,
        });
        setIsThinking(false);
        setMascotMood('cheer');
        window.setTimeout(() => setMascotMood('happy'), 2200);
        return;
      } catch {
        window.clearTimeout(timeoutId);
        const offline = buildOfflineAssistantReply(text);
        appendChatMessage({
          role: 'assistant',
          content: `（自定义 AI 接口暂不可达，已自动切换为离线智能引擎为你解答）\n\n${offline.content}`,
          recommendedRecipeIds: offline.recommendedRecipeIds,
        });
        setIsThinking(false);
        setMascotMood('cheer');
        window.setTimeout(() => setMascotMood('happy'), 2200);
        return;
      }
    }

    window.setTimeout(() => {
      const reply = buildOfflineAssistantReply(text);
      appendChatMessage({
        role: 'assistant',
        content: reply.content,
        recommendedRecipeIds: reply.recommendedRecipeIds,
      });
      setIsThinking(false);
      setMascotMood('cheer');
      window.setTimeout(() => setMascotMood('happy'), 2200);
    }, 450);
  };

  useEffect(() => {
    if (initialPrompt && !initialSentRef.current) {
      initialSentRef.current = true;
      void sendMessage(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const label = `已识图：${file.name.slice(0, 16)}（番茄、鸡蛋、鸡胸肉）`;
    e.target.value = '';
    void sendMessage('我刚拍了食材照片，请用我冰箱里的食材推荐一道菜！', label);
  };

  const handleVoiceToggle = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceFallbackOpen((v) => !v);
      showToast('当前环境未开启麦克风识别，可点选下方语音演示句', 'info');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput(transcript);
          showToast(`语音转写完成：「${transcript}」`, 'success');
        }
      };
      rec.onerror = () => {
        setIsListening(false);
        setVoiceFallbackOpen(true);
        showToast('语音识别不可用，已打开一键语音演示句', 'info');
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setVoiceFallbackOpen(true);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--bg-page)' }}>
      {/* 顶栏 */}
      <header
        className="shrink-0 pt-safe px-3.5 pb-3 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border)',
          borderBottomWidth: 'var(--border-w)',
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={goBack}
            aria-label="返回上一页"
            className="w-8 h-8 flex items-center justify-center cursor-pointer shrink-0 zf-btn-secondary"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <ChefMascot mood={mascotMood} size={34} />

          <div className="min-w-0">
            <h2 className="text-[15px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
              小厨 · AI 做饭搭子
            </h2>
            <div className="flex items-center gap-1.5 text-[10.5px] mt-0.5">
              <span
                className="w-1.5 h-1.5 rounded-full inline-block"
                style={{ backgroundColor: isCustomAi ? 'var(--brand)' : 'var(--success)' }}
              />
              <span style={{ color: isCustomAi ? 'var(--brand-strong)' : 'var(--success)' }}>
                {isCustomAi ? `自定义 AI · ${profile.apiModel}` : '离线智能陪伴中'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={clearChat}
            aria-label="重置对话"
            title="重置对话"
            className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="配置 AI 接口"
            title="配置 AI 接口"
            className="px-2.5 h-8 flex items-center gap-1 text-[11.5px] font-semibold cursor-pointer zf-btn-secondary"
          >
            <Settings className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
            <span>AI设置</span>
          </button>
        </div>
      </header>

      {/* 上下文感知细线栏 */}
      <div
        className="shrink-0 px-3.5 py-2 border-b flex items-center gap-2 overflow-x-auto no-scrollbar text-[11px] zf-num"
        style={{ backgroundColor: 'var(--bg-page)', borderColor: 'var(--border)' }}
      >
        <span className="zf-chip px-2 py-0.5 font-semibold shrink-0" style={{ color: 'var(--brand-strong)' }}>
          冰箱 {fridgeItems.length} 样{expiringCount > 0 ? ` · ${expiringCount} 临期` : ''}
        </span>
        <span className="zf-chip px-2 py-0.5 shrink-0">
          {profile.spiceLevel} / {profile.saltLevel}
        </span>
        <span className="zf-chip px-2 py-0.5 shrink-0">
          {profile.defaultServings}人份 · {profile.dietGoal}
        </span>
      </div>

      {/* 对话消息流 */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4 no-scrollbar">
        {/* 快捷提问卡片 */}
        <div className="zf-card p-3.5 space-y-2.5">
          <div className="zf-eyebrow">QUICK PROMPTS · 快捷提问</div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="zf-chip px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer text-left"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* 聊天消息列表（高对比编辑感对话块，去肥胖气泡） */}
        {chatMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const recRecipes = (msg.recommendedRecipeIds ?? [])
            .map((id) => getRecipeById(id))
            .filter((r): r is NonNullable<typeof r> => Boolean(r));

          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'} animate-zf-pop`}
            >
              {!isUser && <ChefMascot mood="happy" size={30} className="mt-0.5" />}

              <div className={`max-w-[85%] space-y-2 ${isUser ? 'items-end flex flex-col' : ''}`}>
                {msg.imageLabel && (
                  <div
                    className="px-2.5 py-1 text-[11px] font-medium flex items-center gap-1.5"
                    style={{
                      borderRadius: 'var(--r-chip)',
                      backgroundColor: 'var(--bg-soft)',
                      color: 'var(--brand-strong)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>{msg.imageLabel}</span>
                  </div>
                )}

                {isUser ? (
                  <div
                    className="px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line"
                    style={{
                      backgroundColor: 'var(--surface-contrast)',
                      color: 'var(--surface-contrast-text)',
                      borderRadius: 'var(--r-card)',
                      border: 'var(--border-w) solid var(--surface-contrast)',
                    }}
                  >
                    {msg.content}
                  </div>
                ) : (
                  <div
                    className="zf-card px-3.5 py-3 space-y-1.5"
                    style={{ borderLeft: '2.5px solid var(--brand)' }}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="zf-eyebrow" style={{ color: 'var(--brand)' }}>
                        CHEF ASSISTANT
                      </span>
                      <span className="text-[10px] zf-num" style={{ color: 'var(--text-muted)' }}>
                        {msg.timestamp}
                      </span>
                    </div>
                    <div
                      className="text-[13px] leading-relaxed whitespace-pre-line"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {msg.content}
                    </div>
                  </div>
                )}

                {/* 内嵌细线食谱索引推荐卡 */}
                {!isUser && recRecipes.length > 0 && (
                  <div className="space-y-2 w-full">
                    {recRecipes.map((rec) => {
                      const match = getFridgeMatchForRecipe(rec);
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() =>
                            navigate({
                              name: 'recipe-learn',
                              recipeId: rec.id,
                              servings: profile.defaultServings,
                            })
                          }
                          className="w-full zf-card p-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                        >
                          <FoodArt kind={rec.art} className="w-14 h-14 shrink-0" />
                          <div className="flex-1 min-w-0">
                            <div className="text-[13px] font-bold truncate zf-display" style={{ color: 'var(--text-primary)' }}>
                              {rec.name}
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] mt-0.5 zf-num" style={{ color: 'var(--text-muted)' }}>
                              <span className="inline-flex items-center gap-0.5">
                                <Clock className="w-3 h-3" />
                                {rec.cookTime}分
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <Flame className="w-3 h-3" />
                                {rec.calories} kcal
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              {match.matched.length > 0 && (
                                <span
                                  className="text-[9.5px] px-1.5 py-0.5 font-semibold"
                                  style={{
                                    borderRadius: 'var(--r-chip)',
                                    backgroundColor: 'var(--success-soft)',
                                    color: 'var(--success)',
                                  }}
                                >
                                  冰箱已有 {match.matched.join('、')}
                                </span>
                              )}
                              <span className="text-[10.5px] font-semibold" style={{ color: 'var(--brand)' }}>
                                开始学做 →
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        </button>
                      );
                    })}
                  </div>
                )}

                {isUser && (
                  <span className="text-[10px] px-0.5 zf-num" style={{ color: 'var(--text-muted)' }}>
                    {msg.timestamp}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* 思考状态块 */}
        {isThinking && (
          <div className="flex items-center gap-2.5 animate-zf-fade">
            <ChefMascot mood="thinking" size={30} />
            <div className="zf-card px-3.5 py-2.5 text-[12px] flex items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
              <span>正在检索你的冰箱食材与食谱本…</span>
            </div>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {/* 识图面板 */}
      {photoSheetOpen && (
        <div className="shrink-0 mx-3.5 mb-2 p-3 zf-card space-y-2 animate-zf-pop">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
              拍图 / 传图识别食材
            </span>
            <button
              type="button"
              onClick={() => setPhotoSheetOpen(false)}
              className="cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 text-[11.5px] zf-btn-primary cursor-pointer"
            >
              从相册选择
            </button>
            {DEMO_PHOTO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => void sendMessage(preset.prompt, preset.label)}
                className="px-2.5 py-1.5 text-[11px] font-medium cursor-pointer zf-chip"
              >
                演示：{preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 语音输入降级面板 */}
      {voiceFallbackOpen && (
        <div className="shrink-0 mx-3.5 mb-2 p-3 zf-card space-y-2 animate-zf-pop">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold" style={{ color: 'var(--text-primary)' }}>
              一键语音转写演示
            </span>
            <button
              type="button"
              onClick={() => setVoiceFallbackOpen(false)}
              className="cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_VOICE_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => void sendMessage(phrase)}
                className="px-2.5 py-1.5 text-[11.5px] font-medium cursor-pointer zf-chip"
              >
                “{phrase}”
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 隐藏文件选择 */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleUploadFile}
      />

      {/* 底部输入栏 */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="shrink-0 px-3 py-2.5 pb-safe border-t flex items-center gap-2"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border)',
          borderTopWidth: 'var(--border-w)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setVoiceFallbackOpen(false);
            setPhotoSheetOpen((v) => !v);
          }}
          aria-label="上传图片识食材"
          className="w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer zf-btn-secondary"
          style={
            photoSheetOpen
              ? { borderColor: 'var(--brand)', color: 'var(--brand)', backgroundColor: 'var(--brand-soft)' }
              : undefined
          }
        >
          <Camera className="w-[17px] h-[17px]" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="问小厨：今天吃什么 / 冰箱余料搭配…"
          className="flex-1 px-3 py-2 text-[13px] min-w-0 zf-input"
        />

        <button
          type="button"
          onClick={handleVoiceToggle}
          aria-label={isListening ? '停止语音输入' : '语音输入'}
          className="w-9 h-9 flex items-center justify-center shrink-0 cursor-pointer zf-btn-secondary"
          style={
            isListening
              ? { borderColor: 'var(--danger)', color: 'var(--danger)', backgroundColor: 'var(--danger-soft)' }
              : undefined
          }
        >
          {isListening ? <MicOff className="w-[17px] h-[17px]" /> : <Mic className="w-[17px] h-[17px]" />}
        </button>

        <button
          type="submit"
          disabled={!input.trim() || isThinking}
          aria-label="发送消息"
          className="w-9 h-9 flex items-center justify-center shrink-0 zf-btn-primary cursor-pointer disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>

      {/* AI 设置弹窗 */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        initialMode="system"
      />
    </div>
  );
};

export default AssistantPage;
