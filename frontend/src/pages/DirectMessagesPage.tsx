import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCheck,
  MessageCircle,
  MessageSquarePlus,
  Search,
  Send,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SubPageHeader } from '../components/common/SubPageHeader';

export interface DirectMessagesPageProps {
  initialPeerName?: string;
}

const QUICK_FOODIE_REPLIES = [
  '这道菜看着好香，求个详细火候！',
  '刚收藏了你的笔记，明天就照着做～',
  '谢谢分享，新手也能轻松跟做！',
  '同款饭搭子握个手，常交流呀',
];

export const DirectMessagesPage: React.FC<DirectMessagesPageProps> = ({ initialPeerName }) => {
  const {
    profile,
    posts,
    dmThreads,
    unreadDmCount,
    activeDmPeer,
    setActiveDmPeer,
    refreshDirectMessages,
    sendDirectMessage,
    markDmRead,
    openDmWith,
    goBack,
    showToast,
  } = useApp();

  const [selectedPeer, setSelectedPeer] = useState<string | null>(
    initialPeerName || activeDmPeer || null
  );
  const [enteredDirectly, setEnteredDirectly] = useState<boolean>(Boolean(initialPeerName));
  const [searchQuery, setSearchQuery] = useState('');
  const [draftText, setDraftText] = useState('');
  const [sending, setSending] = useState(false);

  // 快速发起新私信面板
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [customPeerInput, setCustomPeerInput] = useState('');

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void refreshDirectMessages();
  }, [refreshDirectMessages]);

  useEffect(() => {
    if (initialPeerName) {
      setSelectedPeer(initialPeerName);
      setActiveDmPeer(initialPeerName);
      markDmRead(initialPeerName);
    }
  }, [initialPeerName, markDmRead, setActiveDmPeer]);

  const activeThread = useMemo(
    () => (selectedPeer ? dmThreads.find((t) => t.peerName === selectedPeer) ?? null : null),
    [dmThreads, selectedPeer]
  );

  useEffect(() => {
    if (!selectedPeer) return;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selectedPeer, activeThread?.messages.length]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return dmThreads;
    return dmThreads.filter(
      (t) =>
        t.peerName.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
    );
  }, [dmThreads, searchQuery]);

  // 推荐可发起私信的厨友（好友 + 社区作者）
  const suggestedContacts = useMemo(() => {
    const map = new Map<string, { name: string; avatar: string; subtitle: string }>();
    profile.friends.forEach((f) => {
      if (!map.has(f.nickname)) {
        map.set(f.nickname, {
          name: f.nickname,
          avatar: f.avatar,
          subtitle: f.personaLabel || '掌饭好友',
        });
      }
    });
    posts.forEach((p) => {
      if (!p.isMine && !map.has(p.author)) {
        map.set(p.author, {
          name: p.author,
          avatar: p.authorAvatar,
          subtitle: `${p.city} · 社区厨友`,
        });
      }
    });
    return Array.from(map.values()).slice(0, 8);
  }, [posts, profile.friends]);

  const handleOpenThread = (peerName: string) => {
    setSelectedPeer(peerName);
    setActiveDmPeer(peerName);
    markDmRead(peerName);
  };

  const handleStartNewDm = (peerName: string, peerAvatar?: string) => {
    const clean = peerName.trim();
    if (!clean) {
      showToast('请输入想要私信的厨友昵称', 'warning');
      return;
    }
    setNewChatOpen(false);
    setCustomPeerInput('');
    openDmWith(clean, peerAvatar);
    setSelectedPeer(clean);
  };

  const handleSend = async (textOverride?: string) => {
    if (!selectedPeer) return;
    const rawText = textOverride ?? inputRef.current?.value ?? draftText;
    const text = rawText.trim();
    if (!text || sending) return;
    setSending(true);
    if (!textOverride) {
      setDraftText('');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
    try {
      await sendDirectMessage(selectedPeer, text, activeThread?.peerAvatar);
    } catch {
      // 发送失败：把刚才清空的输入内容还回去，便于重试（错误提示由 AppContext 负责）
      if (!textOverride) {
        const currentValue = inputRef.current?.value ?? '';
        if (!currentValue.trim()) {
          setDraftText(rawText);
          if (inputRef.current) {
            inputRef.current.value = rawText;
          }
        }
      }
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  const handleChatBack = () => {
    if (enteredDirectly) {
      setActiveDmPeer(null);
      goBack();
      return;
    }
    setSelectedPeer(null);
    setActiveDmPeer(null);
  };

  // ==================== 1v1 私信聊天视图 ====================
  if (selectedPeer) {
    const peerAvatar = activeThread?.peerAvatar || '🧑‍🍳';
    const peerColor = activeThread?.peerColor || '#E8EFE3';
    const messages = activeThread?.messages ?? [];

    return (
      <div className="flex-1 min-h-0 flex flex-col bg-[#FAFAF6] overflow-hidden">
        <SubPageHeader
          title={selectedPeer}
          onBack={handleChatBack}
          rightSlot={
            enteredDirectly ? (
              <button
                type="button"
                onClick={() => {
                  setEnteredDirectly(false);
                  setSelectedPeer(null);
                  setActiveDmPeer(null);
                }}
                className="px-2.5 py-1.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[11.5px] font-semibold cursor-pointer transition-colors"
              >
                全部私信
              </button>
            ) : (
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center text-[15px] border border-[#E8EFE3]"
                style={{ backgroundColor: peerColor }}
                aria-hidden="true"
              >
                {peerAvatar}
              </span>
            )
          }
        />

        {/* 对话气泡滚动区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 no-scrollbar">
          {messages.length === 0 ? (
            <div className="bg-white rounded-[22px] border border-[#E8EFE3] p-6 text-center space-y-2.5 shadow-[0_4px_16px_rgba(66,72,63,0.04)] mt-4">
              <div
                className="w-14 h-14 rounded-full mx-auto flex items-center justify-center text-2xl border border-[#E8EFE3]"
                style={{ backgroundColor: peerColor }}
              >
                {peerAvatar}
              </div>
              <div className="text-[14.5px] font-bold text-[#42483F]">{selectedPeer}</div>
              <p className="text-[12px] text-[#8A9185] leading-relaxed">
                你们还没有聊过天，点下方快捷美食问候打个招呼吧～
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = msg.sender === 'me';
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  {!isMe && (
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0 border border-[#E8EFE3]"
                      style={{ backgroundColor: peerColor }}
                    >
                      {peerAvatar}
                    </span>
                  )}
                  <div className={`max-w-[76%] flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`px-3.5 py-2.5 text-[13.5px] leading-relaxed break-words ${
                        isMe
                          ? 'bg-[#91A982] text-white rounded-[20px] rounded-br-[6px] shadow-[0_4px_12px_rgba(145,169,130,0.22)]'
                          : 'bg-white text-[#42483F] border border-[#E8EFE3] rounded-[20px] rounded-bl-[6px] shadow-[0_2px_10px_rgba(66,72,63,0.04)]'
                      }`}
                    >
                      {msg.content}
                    </div>
                    <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-[#8A9185] zf-num">
                      <span>{msg.createdAt}</span>
                      {isMe && <CheckCheck className="w-3 h-3 text-[#91A982]" />}
                    </div>
                  </div>
                  {isMe && (
                    <span className="w-8 h-8 rounded-full bg-[#E8EFE3] border border-[#91A982]/25 flex items-center justify-center text-sm shrink-0">
                      {profile.avatarEmoji}
                    </span>
                  )}
                </div>
              );
            })
          )}
          <div ref={chatEndRef} />
        </div>

        {/* 快捷美食问候 + 底部输入条 */}
        <div className="shrink-0 bg-[#FAFAF6] border-t border-[#E8EFE3] px-3.5 pt-2.5 pb-3 pb-safe space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_FOODIE_REPLIES.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={sending}
                onClick={() => void handleSend(chip)}
                className="px-2.5 py-1 rounded-full bg-white hover:bg-[#E8EFE3]/80 border border-[#E8EFE3] text-[#5B7350] text-[11px] font-medium shrink-0 cursor-pointer transition-colors disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              enterKeyHint="send"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onInput={(e) => setDraftText(e.currentTarget.value)}
              onCompositionEnd={(e) => setDraftText(e.currentTarget.value)}
              onBlur={(e) => setDraftText(e.currentTarget.value)}
              placeholder={`发私信给 ${selectedPeer}…`}
              maxLength={240}
              className="flex-1 min-w-0 bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-full px-4 py-2.5 text-[13px] text-[#42483F] placeholder:text-[#8A9185] outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="发送私信"
              className="h-10 px-3.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] active:scale-95 text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition-all disabled:opacity-40 shadow-[0_4px_12px_rgba(145,169,130,0.28)]"
            >
              <Send className="w-3.5 h-3.5 shrink-0" />
              <span>发送</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ==================== 私信收件箱列表视图 ====================
  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#FAFAF6] overflow-hidden relative">
      <SubPageHeader
        title="私信"
        subtitle={unreadDmCount > 0 ? `${unreadDmCount} 条未读消息` : '饭搭子私信交流'}
        onBack={goBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            aria-label="发起新私信"
            className="w-9 h-9 rounded-full bg-[#E8EFE3]/85 hover:bg-[#DCE7D5] text-[#42483F] flex items-center justify-center cursor-pointer transition-colors"
          >
            <MessageSquarePlus className="w-4.5 h-4.5" strokeWidth={2} />
          </button>
        }
      />

      {/* 搜索栏 + 快速发私信入口 */}
      <div className="shrink-0 px-4 pt-3 pb-2 space-y-2.5 bg-[#FAFAF6]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#8A9185] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索厨友昵称或聊天记录"
            className="w-full bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-full pl-9 pr-8 py-2 text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="清空搜索"
              className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[#687063] flex items-center justify-center absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* 快捷开启新对话横条 */}
        <div className="flex items-center justify-between px-3 py-2 rounded-[16px] bg-[#E8EFE3]/65 border border-[#91A982]/20">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-3.5 h-3.5 text-[#6E8760] shrink-0" />
            <span className="text-[11.5px] text-[#5B7350] truncate">
              发起厨友私信
            </span>
          </div>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="px-2.5 py-1 rounded-full bg-white text-[#42483F] text-[11px] font-semibold border border-[#E8EFE3] shrink-0 cursor-pointer hover:bg-[#FAFAF6]"
          >
            发新私信
          </button>
        </div>
      </div>

      {/* 会话列表 */}
      <div className="flex-1 overflow-y-auto px-4 pt-1 pb-8 space-y-2 no-scrollbar">
        {filteredThreads.length === 0 ? (
          <div className="bg-white rounded-[22px] border border-[#E8EFE3] p-8 text-center space-y-3 mt-4">
            <div className="w-12 h-12 rounded-full bg-[#E8EFE3] text-[#6E8760] flex items-center justify-center mx-auto">
              <MessageCircle className="w-6 h-6" />
            </div>
            <p className="text-[13px] text-[#8A9185]">
              {searchQuery ? '没有找到匹配的私信会话' : '还没有私信会话，去和厨友打个招呼吧'}
            </p>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="px-4 py-2 rounded-full bg-[#91A982] text-white text-[12.5px] font-semibold cursor-pointer"
            >
              发起第一条私信
            </button>
          </div>
        ) : (
          filteredThreads.map((thread) => (
            <button
              key={thread.peerName}
              type="button"
              onClick={() => handleOpenThread(thread.peerName)}
              className="w-full text-left bg-white hover:bg-[#FCFDF9] active:scale-[0.99] rounded-[20px] p-3.5 border border-[#E8EFE3] hover:border-[#91A982]/50 flex items-center gap-3 cursor-pointer transition-all shadow-[0_2px_10px_rgba(66,72,63,0.03)]"
            >
              <div className="relative shrink-0">
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center text-xl border border-[#E8EFE3]"
                  style={{ backgroundColor: thread.peerColor || '#E8EFE3' }}
                >
                  {thread.peerAvatar || '🧑‍🍳'}
                </div>
                {thread.unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E99A68] text-white text-[10px] font-bold flex items-center justify-center border-2 border-white zf-num">
                    {thread.unreadCount > 99 ? '99+' : thread.unreadCount}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-bold text-[#42483F] truncate">
                    {thread.peerName}
                  </span>
                  <span className="text-[10.5px] text-[#8A9185] shrink-0 zf-num">
                    {thread.lastTime}
                  </span>
                </div>
                <p
                  className={`text-[12px] truncate mt-1 ${
                    thread.unreadCount > 0 ? 'text-[#42483F] font-medium' : 'text-[#8A9185]'
                  }`}
                >
                  {thread.lastMessage}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      {/* 发起新私信弹层 */}
      {newChatOpen && (
        <div
          className="absolute inset-0 z-40 bg-[#42483F]/35 backdrop-blur-[2px] flex items-end justify-center animate-zf-fade"
          onClick={() => setNewChatOpen(false)}
        >
          <div
            className="w-full bg-[#FAFAF6] rounded-t-[28px] border-t border-[#E8EFE3] p-4 pb-safe space-y-4 max-h-[78%] flex flex-col animate-zf-pop shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[15.5px] font-bold text-[#42483F]">
                选择厨友发起私信
              </h3>
              <button
                type="button"
                onClick={() => setNewChatOpen(false)}
                aria-label="关闭"
                className="w-8 h-8 rounded-full bg-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleStartNewDm(customPeerInput);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={customPeerInput}
                onChange={(e) => setCustomPeerInput(e.target.value)}
                placeholder="输入厨友昵称直接发起聊天…"
                className="flex-1 bg-white border border-[#E8EFE3] focus:border-[#91A982] rounded-full px-3.5 py-2 text-[12.5px] text-[#42483F] outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[12px] font-semibold cursor-pointer shrink-0"
              >
                发私信
              </button>
            </form>

            <div className="flex-1 overflow-y-auto space-y-2 no-scrollbar">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#687063]">
                <UserPlus className="w-3.5 h-3.5 text-[#91A982]" />
                <span>好友与活跃厨友</span>
              </div>
              {suggestedContacts.map((contact) => (
                <button
                  key={contact.name}
                  type="button"
                  onClick={() => handleStartNewDm(contact.name, contact.avatar)}
                  className="w-full text-left bg-white hover:bg-[#E8EFE3]/55 rounded-[16px] p-2.5 border border-[#E8EFE3] flex items-center justify-between gap-2.5 cursor-pointer transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#E8EFE3] flex items-center justify-center text-base shrink-0">
                      {contact.avatar}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#42483F] truncate">
                        {contact.name}
                      </div>
                      <div className="text-[11px] text-[#8A9185] truncate">
                        {contact.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#E8EFE3] text-[#5B7350] text-[11px] font-semibold shrink-0">
                    去私信
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DirectMessagesPage;
