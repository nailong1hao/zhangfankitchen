import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Camera, FileText, Hash, ImagePlus, Trash2, Trophy, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { readAndCompressImage } from '../../utils/imageUpload';
import type { DraftItem, FoodArtKind } from '../../types';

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

export interface ChallengePublishContext {
  id: string;
  title: string;
  tag?: string;
}

export interface PublishPostModalProps {
  open: boolean;
  onClose: () => void;
  initialDraft?: DraftItem | null;
  challengeContext?: ChallengePublishContext | null;
  onPublished?: () => void;
}

export const PublishPostModal: React.FC<PublishPostModalProps> = ({
  open,
  onClose,
  initialDraft,
  challengeContext,
  onPublished,
}) => {
  const { recipes, addPost, saveDraft, deleteDraft, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['#新手首秀']);
  const [customTag, setCustomTag] = useState('');
  const [art, setArt] = useState<FoodArtKind>('tomato-egg');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [recipeId, setRecipeId] = useState<string>('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialDraft) {
      setTitle(initialDraft.title);
      setContent(initialDraft.content);
      setSelectedTags(initialDraft.tags.length > 0 ? initialDraft.tags : ['#掌饭打卡']);
      setArt(initialDraft.art);
      setImageUrl(initialDraft.imageUrl ?? '');
      setRecipeId('');
    } else if (challengeContext) {
      const challengeTag = `#${challengeContext.title.replace(/\s+/g, '')}`;
      setTitle('');
      setContent('');
      setSelectedTags([challengeTag, '#美食大赛参赛']);
      setCustomTag('');
      setArt('tomato-egg');
      setImageUrl('');
      setRecipeId('');
    } else {
      setTitle('');
      setContent('');
      setSelectedTags(['#新手首秀']);
      setCustomTag('');
      setArt('tomato-egg');
      setImageUrl('');
      setRecipeId('');
    }
  }, [open, initialDraft, challengeContext]);

  if (!open) return null;

  const activeChallengeId = challengeContext?.id ?? initialDraft?.challengeId;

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
        setTitle(
          challengeContext
            ? `参赛打卡：${matched.name}`
            : `今日打卡：${matched.name}`
        );
      }
    }
  };

  const handlePickImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await readAndCompressImage(file, 840, 0.78);
      setImageUrl(compressed);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '图片读取失败，请重试', 'warning');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveDraft = () => {
    if (!title.trim() && !content.trim() && !imageUrl) {
      showToast('先写点标题、感受或上传配图再存草稿吧', 'warning');
      return;
    }
    saveDraft({
      title: title.trim() || '未命名做饭灵感',
      content: content.trim() || '记录下今天想尝试的一道菜。',
      tags: selectedTags.length > 0 ? selectedTags : ['#掌饭打卡'],
      art,
      imageUrl: imageUrl || undefined,
      challengeId: activeChallengeId,
    });
    if (initialDraft) {
      deleteDraft(initialDraft.id);
    }
    onClose();
  };

  const handlePublish = () => {
    if (!imageUrl) {
      showToast('请先从相册上传一张美食照片作为作品配图', 'warning');
      return;
    }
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
      imageUrl,
      recipeId: recipeId || undefined,
      challengeId: activeChallengeId,
    });
    if (initialDraft) {
      deleteDraft(initialDraft.id);
    }
    onPublished?.();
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
            <div className="zf-eyebrow">{challengeContext ? 'CONTEST SUBMISSION' : 'NEW ENTRY'}</div>
            <h3 className="text-[16px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
              {challengeContext
                ? '发帖参加美食大赛'
                : initialDraft
                  ? '继续编辑草稿'
                  : '发布厨房作品'}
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
          {/* 参赛通道专属横幅 或 鼓励不攀比提示条 */}
          {challengeContext ? (
            <div
              className="px-3.5 py-2.5 text-[12px] leading-relaxed flex items-start gap-2"
              style={{
                backgroundColor: 'var(--brand-soft)',
                color: 'var(--brand-strong)',
                borderLeft: '3px solid var(--brand)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              <Trophy className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">正在参赛：{challengeContext.title}</div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  通过此通道发布作品即视为参赛成功，按帖子点赞量实时排名。
                </div>
              </div>
            </div>
          ) : (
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
          )}

          {/* 从相册上传配图（必选） */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-[12.5px] font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                <Camera className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                作品配图（从相册上传）*
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-3 h-3" /> 移除重选
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickImage}
              className="hidden"
            />

            {imageUrl ? (
              <div
                className="relative overflow-hidden border"
                style={{
                  borderColor: 'var(--border-strong)',
                  borderRadius: 'var(--r-media)',
                }}
              >
                <img
                  src={imageUrl}
                  alt="作品配图预览"
                  className="w-full h-48 object-cover block"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2.5 right-2.5 px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(20, 18, 16, 0.72)',
                    color: '#FFFFFF',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <Camera className="w-3.5 h-3.5" /> 更换相册图片
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full py-8 px-4 border border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: 'var(--r-media)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div
                  className="w-11 h-11 flex items-center justify-center border"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border)',
                    borderRadius: 'var(--r-btn)',
                    color: 'var(--brand)',
                  }}
                >
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {uploading ? '正在压缩并读取照片…' : '点击从相册上传美食实拍图'}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  支持 JPG / PNG / WebP，本地相册直选，自动适配画幅
                </div>
              </button>
            )}
          </div>

          {/* 标题 */}
          <div>
            <label className="block text-[12.5px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              作品标题 *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={40}
              placeholder={
                challengeContext
                  ? `例如：我的参赛作品——香浓热乎的秋日炖菜`
                  : '例如：第一次做番茄炒蛋居然没糊锅'
              }
              className="w-full px-3.5 py-2.5 text-[13.5px] zf-input"
            />
          </div>

          {/* 感受内容 */}
          <div>
            <label className="block text-[12.5px] font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              下厨记录与心得 *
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
              {selectedTags
                .filter((t) => !PRESET_TAGS.includes(t))
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className="px-2.5 py-1 text-[11px] font-medium cursor-pointer zf-chip-active"
                  >
                    {tag} ×
                  </button>
                ))}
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
            disabled={uploading}
            className="flex-1 py-2.5 text-[13.5px] zf-btn-primary cursor-pointer"
          >
            {challengeContext ? '发布帖子并参加大赛' : '发布作品'}
          </button>
        </div>
      </div>
    </div>
  );
};
