import React, { useEffect, useState } from 'react';
import { BookOpen, Check, FileText, Hash, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { FoodArt } from '../FoodArt';
import type { DraftItem, FoodArtKind } from '../../types';

const ART_CHOICES: Array<{ kind: FoodArtKind; label: string }> = [
  { kind: 'tomato-egg', label: '番茄炒蛋' },
  { kind: 'fried-tomato-egg', label: '番茄炸蛋' },
  { kind: 'chicken-grain-bowl', label: '嫩鸡杂粮碗' },
  { kind: 'chestnut-chicken', label: '板栗烧鸡' },
  { kind: 'baby-steamed-egg', label: '嫩滑蒸蛋' },
  { kind: 'steamed-fish', label: '清蒸鲈鱼' },
  { kind: 'fermented-rice-balls', label: '桂花圆子' },
  { kind: 'tomato-beef-soup', label: '西红柿牛腩' },
  { kind: 'garlic-broccoli', label: '蒜蓉西兰花' },
  { kind: 'caramel-pudding', label: '焦糖布丁' },
  { kind: 'osmanthus-latte', label: '桂花拿铁' },
  { kind: 'shrimp-salad', label: '鲜虾沙拉' },
];

const PRESET_TAGS = [
  '#新手首秀',
  '#零翻车',
  '#翻车互助',
  '#宝妈快手菜',
  '#减脂打卡',
  '#冰箱清仓',
  '#北京秋日',
  '#独居也要好好吃饭',
];

export interface PublishPostModalProps {
  open: boolean;
  onClose: () => void;
  initialDraft?: DraftItem | null;
}

export const PublishPostModal: React.FC<PublishPostModalProps> = ({
  open,
  onClose,
  initialDraft,
}) => {
  const { recipes, addPost, saveDraft, deleteDraft, showToast } = useApp();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['#新手首秀']);
  const [customTag, setCustomTag] = useState('');
  const [art, setArt] = useState<FoodArtKind>('tomato-egg');
  const [recipeId, setRecipeId] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    if (initialDraft) {
      setTitle(initialDraft.title);
      setContent(initialDraft.content);
      setSelectedTags(initialDraft.tags.length > 0 ? initialDraft.tags : ['#掌饭打卡']);
      setArt(initialDraft.art);
      setRecipeId('');
    } else {
      setTitle('');
      setContent('');
      setSelectedTags(['#新手首秀']);
      setCustomTag('');
      setArt('tomato-egg');
      setRecipeId('');
    }
  }, [open, initialDraft]);

  if (!open) return null;

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : prev.length < 4 ? [...prev, tag] : prev
    );
  };

  const handleAddCustomTag = () => {
    const clean = customTag.trim().replace(/^#*/, '');
    if (!clean) return;
    const formatted = `#${clean}`;
    if (!selectedTags.includes(formatted) && selectedTags.length < 4) {
      setSelectedTags((prev) => [...prev, formatted]);
    }
    setCustomTag('');
  };

  const handleSelectRecipe = (id: string) => {
    setRecipeId(id);
    const matched = recipes.find((r) => r.id === id);
    if (matched) {
      setArt(matched.art);
      if (!title.trim()) {
        setTitle(`今日打卡：${matched.name}`);
      }
    }
  };

  const handleSaveDraft = () => {
    if (!title.trim() && !content.trim()) {
      showToast('先写点标题或感受再存草稿吧', 'warning');
      return;
    }
    saveDraft({
      title: title.trim() || '未命名做饭灵感',
      content: content.trim() || '记录下今天想尝试的一道菜。',
      tags: selectedTags.length > 0 ? selectedTags : ['#掌饭打卡'],
      art,
    });
    if (initialDraft) {
      deleteDraft(initialDraft.id);
    }
    onClose();
  };

  const handlePublish = () => {
    if (!title.trim()) {
      showToast('给作品起一个简洁的小标题吧', 'warning');
      return;
    }
    if (!content.trim()) {
      showToast('写两句做饭感受，翻车记录同样欢迎分享', 'warning');
      return;
    }
    addPost({
      title: title.trim(),
      content: content.trim(),
      tags: selectedTags.length > 0 ? selectedTags : ['#掌饭打卡'],
      art,
      recipeId: recipeId || undefined,
    });
    if (initialDraft) {
      deleteDraft(initialDraft.id);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[404px] max-h-[88vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className="flex items-center justify-between px-5 py-3.5 border-b shrink-0"
          style={{ borderColor: 'var(--border)', borderBottomWidth: 'var(--border-w)' }}
        >
          <div>
            <div className="zf-eyebrow">NEW ENTRY</div>
            <h3 className="text-[16px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {initialDraft ? '继续编辑草稿' : '发布厨房作品'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭发布弹窗"
            className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 内容滚动区 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 no-scrollbar">
          {/* 鼓励不攀比提示条 */}
          <div
            className="px-3.5 py-2.5 text-[12px] leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-soft)',
              color: 'var(--text-secondary)',
              borderLeft: '2.5px solid var(--brand)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            不比摆盘不攀比，无论成功或小翻车，每一顿认真完成的饭菜都值得被记录。
          </div>

          {/* 封面配图选择 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                选择静物封面
              </label>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {ART_CHOICES.find((c) => c.kind === art)?.label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {ART_CHOICES.map((item) => {
                const active = art === item.kind;
                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() => setArt(item.kind)}
                    className="relative p-1 flex flex-col items-center gap-1 transition-colors cursor-pointer"
                    style={{
                      borderRadius: 'var(--r-btn)',
                      backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-page)',
                      border: `var(--border-w) solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                    }}
                  >
                    <FoodArt kind={item.kind} className="w-full h-11" />
                    <span
                      className="text-[10px] font-medium truncate w-full text-center"
                      style={{ color: active ? 'var(--brand-strong)' : 'var(--text-secondary)' }}
                    >
                      {item.label}
                    </span>
                    {active && (
                      <span
                        className="absolute top-1.5 right-1.5 w-4 h-4 flex items-center justify-center text-white"
                        style={{ backgroundColor: 'var(--brand)', borderRadius: 'var(--r-chip)' }}
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 标题 */}
          <div>
            <label className="block text-[12.5px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              作品标题
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={40}
              placeholder="例如：第一次做番茄炒蛋居然没糊锅"
              className="w-full px-3.5 py-2.5 text-[13.5px] zf-input"
            />
          </div>

          {/* 感受内容 */}
          <div>
            <label className="block text-[12.5px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              下厨记录与心得
            </label>
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              maxLength={240}
              placeholder="记录火候心得、味道惊喜，或邀请饭搭子一起支招…"
              className="w-full px-3.5 py-2.5 text-[13px] leading-relaxed resize-none zf-input"
            />
          </div>

          {/* 关联食谱 */}
          <div>
            <label className="flex items-center gap-1.5 text-[12.5px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              <BookOpen className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
              关联同款食谱（可选）
            </label>
            <select
              value={recipeId}
              onChange={(e) => handleSelectRecipe(e.target.value)}
              className="w-full px-3.5 py-2.5 text-[13px] zf-input"
            >
              <option value="">暂不关联食谱</option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}（{r.cookTime}分钟 · {r.difficulty}）
                </option>
              ))}
            </select>
          </div>

          {/* 话题标签 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="flex items-center gap-1 text-[12.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                <Hash className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                话题标签
              </label>
              <span className="text-[11px] zf-num" style={{ color: 'var(--text-muted)' }}>
                {selectedTags.length} / 4
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {PRESET_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className={`px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                      active ? 'zf-chip-active' : 'zf-chip'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customTag}
                onChange={(e) => setCustomTag(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTag();
                  }
                }}
                placeholder="输入自定义话题，回车添加"
                className="flex-1 px-3 py-1.5 text-[12px] zf-input"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                className="px-3 py-1.5 text-[12px] font-semibold cursor-pointer zf-btn-secondary"
              >
                添加
              </button>
            </div>
          </div>
        </div>

        {/* 底部操作区 */}
        <div
          className="px-5 py-3.5 border-t flex items-center gap-3 shrink-0 pb-safe"
          style={{
            borderColor: 'var(--border)',
            borderTopWidth: 'var(--border-w)',
            backgroundColor: 'var(--bg-page)',
          }}
        >
          <button
            type="button"
            onClick={handleSaveDraft}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-[13px] cursor-pointer zf-btn-secondary"
          >
            <FileText className="w-4 h-4" />
            存草稿
          </button>
          <button
            type="button"
            onClick={handlePublish}
            className="flex-1 py-2.5 text-[13.5px] zf-btn-primary cursor-pointer"
          >
            发布作品
          </button>
        </div>
      </div>
    </div>
  );
};
