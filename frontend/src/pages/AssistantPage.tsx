import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Clock,
  Flame,
  Image as ImageIcon,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SubPageHeader } from '../components/common/SubPageHeader';
import { FoodArt } from '../components/FoodArt';

export interface AssistantPageProps {
  initialPrompt?: string;
}

const CHEF_HAT_IMG = '/assets/chef/chef_hat_13dc4ac8.png';
const CHEF_HUMAN_IMG = '/assets/chef/chef_character1_49b4b221.png';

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
  abort?: () => void;
}

export const AssistantPage: React.FC<AssistantPageProps> = ({ initialPrompt }) => {
  const {
    profile,
    fridgeItems,
    chatMessages,
    sendAssistantMessage,
    clearChat,
    getRecipeById,
    getFridgeMatchForRecipe,
    goBack,
    navigate,
    showToast,
  } = useApp();

  const [input, setInput] = useState('');
  const [chefForm, setChefForm] = useState<'hat' | 'human'>('hat');
  const [isThinking, setIsThinking] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [showQuickBar, setShowQuickBar] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceFallbackOpen, setVoiceFallbackOpen] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initialSentRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mountedRef = useRef(true);

  const cleanupRecognition = (useAbort: boolean) => {
    const rec = recognitionRef.current;
    if (!rec) return;
    recognitionRef.current = null;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      if (useAbort && typeof rec.abort === 'function') {
        rec.abort();
      } else {
        rec.stop();
      }
    } catch {
      // 忽略已停止或未启动实例抛出的异常
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupRecognition(true);
    };
  }, []);

  const expiringCount = useMemo(
    () => fridgeItems.filter((f) => f.remainingDays <= 2).length,
    [fridgeItems]
  );

  const avatarImg = chefForm === 'hat' ? CHEF_HAT_IMG : CHEF_HUMAN_IMG;

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isThinking]);

  const sendMessage = async (rawText: string, imageLabel?: string) => {
    const text = rawText.trim();
    if (!text || isThinking) return;

    setInput('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    setPhotoSheetOpen(false);
    setVoiceFallbackOpen(false);
    setShowQuickBar(false);

    setIsThinking(true);
    try {
      await sendAssistantMessage(text, imageLabel);
    } finally {
      if (mountedRef.current) {
        setIsThinking(false);
      }
    }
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
      cleanupRecognition(false);
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setPhotoSheetOpen(false);
      setVoiceFallbackOpen((v) => !v);
      showToast('当前环境未开启麦克风识别，可点选下方语音演示句', 'info');
      return;
    }

    // 启动新实例前先彻底清理旧实例，防止重复监听
    cleanupRecognition(true);

    try {
      const rec = new SpeechRec();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        if (!mountedRef.current || recognitionRef.current !== rec) return;
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput(transcript);
          showToast(`语音转写完成：「${transcript}」`, 'success');
        }
      };
      rec.onerror = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        if (!mountedRef.current) return;
        setIsListening(false);
        setVoiceFallbackOpen(true);
        showToast('语音识别不可用，已打开一键语音演示句', 'info');
      };
      rec.onend = () => {
        if (recognitionRef.current === rec) {
          recognitionRef.current = null;
        }
        if (!mountedRef.current) return;
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      cleanupRecognition(true);
      if (mountedRef.current) {
        setIsListening(false);
        setVoiceFallbackOpen(true);
      }
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAF6]">
      {/* 统一二级页顶栏（单一标准返回箭头） */}
      <SubPageHeader
        title="小厨助手"
        subtitle={`冰箱 ${fridgeItems.length} 样食材`}
        onBack={goBack}
        className="bg-[#E8EFE3]/80 border-[#DCE6D5]"
        rightSlot={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setChefForm((prev) => (prev === 'hat' ? 'human' : 'hat'))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/90 hover:bg-white text-[#5B7350] text-[11px] font-semibold border border-[#91A982]/20 transition-colors cursor-pointer"
              aria-label="切换助手形象"
              title="切换厨师帽 / 人形小厨"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{chefForm === 'hat' ? '变人形' : '变厨帽'}</span>
            </button>
            <button
              type="button"
              onClick={() => void clearChat().catch(() => {})}
              aria-label="重置对话"
              title="重置对话"
              className="w-8 h-8 rounded-full bg-white/85 hover:bg-white text-[#5D6659] flex items-center justify-center border border-[#91A982]/20 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        }
      />

      {/* 上下文感知柔绿胶囊栏 */}
      <div className="shrink-0 px-3.5 py-2 bg-[#FAFAF6] border-b border-[#E8EFE3] flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px] zf-num">
        <span className="px-2.5 py-0.5 rounded-full bg-[#E8EFE3] text-[#556B49] font-semibold shrink-0">
          冰箱 {fridgeItems.length} 样{expiringCount > 0 ? ` · ${expiringCount} 临期` : ''}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E8ECE4] text-[#687063] shrink-0">
          {profile.spiceLevel} / {profile.saltLevel}
        </span>
        <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E8ECE4] text-[#687063] shrink-0">
          {profile.defaultServings}人份 · {profile.dietGoal}
        </span>
      </div>

      {/* 对话消息滚动画布 */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-3.5 no-scrollbar">
        {/* 小厨形象欢迎头 */}
        <div className="flex flex-col items-center justify-center py-2 text-center">
          <button
            type="button"
            onClick={() => setChefForm((prev) => (prev === 'hat' ? 'human' : 'hat'))}
            className="w-16 h-16 bg-transparent flex items-center justify-center cursor-pointer hover:scale-105 transition-transform"
            title="点击切换小厨形态"
          >
            <img
              src={avatarImg}
              alt="小厨助手形象"
              draggable={false}
              className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(66,72,63,0.16)]"
            />
          </button>
          <div className="text-[14.5px] font-bold text-[#42483F] mt-1">
            快来问问小厨吧！
          </div>
        </div>

        {/* 聊天消息列表 */}
        {chatMessages.map((msg) => {
          const isUser = msg.role === 'user';
          const recRecipes = (msg.recommendedRecipeIds ?? [])
            .map((id) => getRecipeById(id))
            .filter((r): r is NonNullable<typeof r> => Boolean(r));

          return (
            <div
              key={msg.id}
              className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'} animate-zf-pop`}
            >
              {!isUser && (
                <div className="w-8 h-8 flex items-center justify-center shrink-0 mb-0.5">
                  <img
                    src={avatarImg}
                    alt="小厨"
                    draggable={false}
                    className="w-full h-full object-contain"
                  />
                </div>
              )}

              <div className={`max-w-[80%] space-y-2 ${isUser ? 'items-end flex flex-col' : ''}`}>
                {msg.imageLabel && (
                  <div className="px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 bg-[#E8EFE3] text-[#556B49] border border-[#91A982]/25">
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>{msg.imageLabel}</span>
                  </div>
                )}

                <div
                  className={`rounded-[18px] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-[#91A982] text-white rounded-br-md shadow-[0_3px_12px_rgba(145,169,130,0.28)]'
                      : 'bg-white text-[#42483F] border border-[#E8EFE3] rounded-bl-md shadow-[0_2px_10px_rgba(66,72,63,0.04)]'
                  }`}
                >
                  {msg.content}
                </div>

                {/* 内嵌食谱推荐卡 */}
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
                          className="w-full bg-white rounded-[18px] border border-[#E8EFE3] hover:border-[#91A982]/50 shadow-[0_3px_12px_rgba(66,72,63,0.05)] p-2.5 flex items-center gap-2.5 text-left transition-all cursor-pointer"
                        >
                          <FoodArt kind={rec.art} className="w-14 h-14 shrink-0" rounded="rounded-xl" />
                          <div className="flex-1 min-w-0">
                            <div className="text-[13.5px] font-bold text-[#42483F] truncate">
                              {rec.name}
                            </div>
                            <div className="flex items-center gap-2 text-[10.5px] text-[#8A9185] mt-0.5 zf-num">
                              <span className="inline-flex items-center gap-0.5">
                                <Clock className="w-3 h-3" />
                                {rec.cookTime}分
                              </span>
                              <span className="inline-flex items-center gap-0.5">
                                <Flame className="w-3 h-3 text-[#E99A68]" />
                                {rec.calories} 千卡
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              {match.matched.length > 0 && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#556B49] font-medium">
                                  冰箱已有 {match.matched.join('、')}
                                </span>
                              )}
                              <span className="text-[11px] font-semibold text-[#6E8760]">
                                去学做 →
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 shrink-0 text-[#8A9185]" />
                        </button>
                      );
                    })}
                  </div>
                )}

                <span className="text-[10px] px-1 zf-num text-[#9AA195] block">
                  {msg.timestamp}
                </span>
              </div>
            </div>
          );
        })}

        {/* 思考中三点气泡 */}
        {isThinking && (
          <div className="flex items-end gap-2 justify-start animate-zf-fade">
            <div className="w-8 h-8 flex items-center justify-center shrink-0">
              <img src={avatarImg} alt="小厨思考中" className="w-full h-full object-contain" />
            </div>
            <div className="bg-white border border-[#E8EFE3] rounded-[18px] rounded-bl-md px-4 py-3 flex items-center gap-1.5 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-[#91A982] animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#91A982] animate-bounce [animation-delay:0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#91A982] animate-bounce [animation-delay:0.3s]" />
            </div>
          </div>
        )}

        {/* 快捷提问推荐 */}
        {(chatMessages.length <= 2 || showQuickBar) && !isThinking && (
          <div className="pt-1">
            <div className="flex items-center gap-1 text-[11.5px] text-[#8A9185] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#E99A68]" />
              <span>试试这样问小厨：</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendMessage(q)}
                  className="text-left text-[12px] bg-[#E8EFE3]/85 hover:bg-[#DCE7D5] text-[#42483F] px-3 py-1.5 rounded-2xl transition-colors cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        <div ref={listEndRef} />
      </div>

      {/* 识图面板 */}
      {photoSheetOpen && (
        <div className="shrink-0 mx-3.5 mb-2 p-3.5 bg-white rounded-[20px] border border-[#E8EFE3] shadow-[0_8px_24px_rgba(66,72,63,0.08)] space-y-2.5 animate-zf-pop">
          <div className="flex items-center justify-between">
            <span className="text-[12.5px] font-bold text-[#42483F]">拍图 / 传图识别食材</span>
            <button
              type="button"
              onClick={() => setPhotoSheetOpen(false)}
              className="w-6 h-6 rounded-full hover:bg-[#E8EFE3] flex items-center justify-center text-[#8A9185] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 text-[11.5px] zf-btn-primary rounded-full cursor-pointer"
            >
              从相册选择
            </button>
            {DEMO_PHOTO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => void sendMessage(preset.prompt, preset.label)}
                className="px-2.5 py-1.5 text-[11.5px] font-medium rounded-full bg-[#E8EFE3]/80 hover:bg-[#DCE7D5] text-[#42483F] cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 语音输入降级面板 */}
      {voiceFallbackOpen && (
        <div className="shrink-0 mx-3.5 mb-2 p-3.5 bg-[#FDF1E8] rounded-[20px] border border-[#E99A68]/30 space-y-2 animate-zf-pop">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-bold text-[#A45D41]">快捷语音提问预设</span>
            <button
              type="button"
              onClick={() => setVoiceFallbackOpen(false)}
              className="w-6 h-6 rounded-full hover:bg-white/70 flex items-center justify-center text-[#A45D41] cursor-pointer"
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
                className="px-3 py-1.5 text-[11.5px] font-medium rounded-full bg-white hover:bg-[#FAFAF6] text-[#42483F] border border-[#E99A68]/25 cursor-pointer"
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
          const liveText = (inputRef.current?.value ?? input).trim();
          if (!liveText) return;
          void sendMessage(liveText);
        }}
        className="shrink-0 px-3 py-2.5 pb-safe bg-white border-t border-[#E8EFE3] flex items-center gap-1.5"
      >
        <button
          type="button"
          onClick={() => {
            setVoiceFallbackOpen(false);
            setPhotoSheetOpen((v) => !v);
          }}
          aria-label="拍照或传图识食材"
          title="拍照识食材"
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            photoSheetOpen
              ? 'bg-[#E8EFE3] text-[#556B49]'
              : 'bg-[#FAFAF6] hover:bg-[#E8EFE3] text-[#5C6657]'
          }`}
        >
          <ImageIcon className="w-[17px] h-[17px]" />
        </button>

        <button
          type="button"
          onClick={() => setShowQuickBar((v) => !v)}
          aria-label="展开快捷问题"
          title="快捷问题"
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            showQuickBar ? 'bg-[#91A982] text-white' : 'bg-[#FAFAF6] hover:bg-[#E8EFE3] text-[#5C6657]'
          }`}
        >
          <Plus className="w-4 h-4" />
        </button>

        <input
          ref={inputRef}
          type="text"
          enterKeyHint="send"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onInput={(e) => setInput(e.currentTarget.value)}
          onCompositionEnd={(e) => setInput(e.currentTarget.value)}
          onBlur={(e) => setInput(e.currentTarget.value)}
          placeholder="问做菜技巧、冰箱余料搭配…"
          className="flex-1 min-w-0 bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] rounded-full px-3 py-2 text-[13px] text-[#42483F] placeholder:text-[#8A9185] focus:outline-none transition-colors"
        />

        <button
          type="button"
          onClick={handleVoiceToggle}
          aria-label={isListening ? '停止语音输入' : '语音输入'}
          title="语音提问"
          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            isListening || voiceFallbackOpen
              ? 'bg-[#FDF1E8] text-[#E99A68]'
              : 'bg-[#FAFAF6] hover:bg-[#E8EFE3] text-[#5C6657]'
          }`}
        >
          {isListening ? <MicOff className="w-[17px] h-[17px]" /> : <Mic className="w-[17px] h-[17px]" />}
        </button>

        <button
          type="submit"
          disabled={isThinking}
          aria-label="发送消息"
          className="h-9 px-3 rounded-full bg-[#E99A68] hover:bg-[#E08D58] active:scale-95 disabled:opacity-45 text-white text-[12px] font-bold inline-flex items-center justify-center gap-1 shrink-0 whitespace-nowrap transition-all cursor-pointer shadow-[0_3px_10px_rgba(233,154,104,0.28)]"
        >
          <Send className="w-3.5 h-3.5 shrink-0" />
          <span>发送</span>
        </button>
      </form>
    </div>
  );
};

export default AssistantPage;
