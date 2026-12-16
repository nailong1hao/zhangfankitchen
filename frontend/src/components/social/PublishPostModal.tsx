import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Camera, FileText, Hash, ImagePlus, Trash2, Trophy } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { readAndCompressImage } from '../../utils/imageUpload';
import { SubPageHeader } from '../common/SubPageHeader';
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

  const headerTitle = challengeContext
    ? '发帖参加美食大赛'
    : initialDraft
      ? '继续编辑草稿'
      : '发布厨房作品';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={onClose}
    >
      <div
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={headerTitle}
          subtitle="鼓励不攀比，记录认真完成的每一餐"
          onBack={onClose}
          rightSlot={
            <button
              type="button"
              onClick={handleSaveDraft}
              className="px-3 py-1.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>存草稿</span>
            </button>
          }
        />

        {/* 内容滚动区 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
          {/* 参赛通道专属横幅 或 鼓励不攀比提示条 */}
          {challengeContext ? (
            <div className="px-3.5 py-3 rounded-[18px] bg-[#FDF1E8] border border-[#E99A68]/40 text-[#A45D41] text-[12px] leading-relaxed flex items-start gap-2.5">
              <Trophy className="w-4 h-4 shrink-0 mt-0.5 text-[#D88246]" />
              <div>
                <div className="font-bold">正在参赛：{challengeContext.title}</div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  通过此通道发布作品即视为参赛成功，按帖子点赞量实时排名。
                </div>
              </div>
            </div>
          ) : (
            <div className="px-3.5 py-2.5 rounded-[16px] bg-[#E8EFE3]/75 border border-[#91A982]/25 text-[#5B7350] text-[12px] leading-relaxed">
              不比摆盘不攀比，无论成功或小翻车，每一顿认真完成的饭菜都值得被记录。
            </div>
          )}

          {/* 从相册上传配图（必选） */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-bold text-[#42483F] flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-[#91A982]" />
                <span>作品配图（相册上传）*</span>
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[11.5px] font-medium text-[#D96B52] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>移除重选</span>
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
              <div className="relative rounded-[16px] overflow-hidden border border-[#E8EFE3]">
                <img
                  src={imageUrl}
                  alt="作品配图预览"
                  className="w-full h-52 object-cover block"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-full bg-[#42483F]/75 text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>更换相册图片</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full py-8 px-4 rounded-[16px] border border-dashed border-[#91A982]/45 bg-[#FAFAF6] hover:bg-[#E8EFE3]/45 flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <div className="w-12 h-12 rounded-full bg-[#E8EFE3] text-[#6E8760] flex items-center justify-center">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <div className="text-[13px] font-bold text-[#42483F]">
                  {uploading ? '正在压缩并读取照片…' : '点击从相册上传美食实拍图'}
                </div>
                <div className="text-[11px] text-[#8A9185]">
                  支持 JPG / PNG / WebP，本地相册直选，自动适配画幅
                </div>
              </button>
            )}
          </section>

          {/* 标题与正文卡片 */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                作品标题 *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={40}
                placeholder={
                  challengeContext
                    ? '例如：我的参赛作品——香浓热乎的秋日炖菜'
                    : '例如：第一次做番茄炒蛋居然没糊锅'
                }
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13.5px] text-[#42483F] placeholder:text-[#8A9185] outline-none"
              />
            </div>

            <div>
              <label className="block text-[12.5px] font-bold text-[#42483F] mb-1.5">
                下厨记录与心得 *
              </label>
              <textarea
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={240}
                placeholder="记录火候心得、味道惊喜，或邀请饭搭子一起支招…"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] placeholder:text-[#8A9185] leading-relaxed resize-none outline-none"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#42483F] mb-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#91A982]" />
                <span>关联同款食谱（可选）</span>
              </label>
              <select
                value={recipeId}
                onChange={(e) => handleSelectRecipe(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] outline-none"
              >
                <option value="">暂不关联食谱</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}（{r.cookTime}分钟 · {r.difficulty}）
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* 话题标签卡片 */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1 text-[12.5px] font-bold text-[#42483F]">
                <Hash className="w-3.5 h-3.5 text-[#91A982]" />
                <span>话题标签</span>
              </label>
              <span className="text-[11px] text-[#8A9185] zf-num">{selectedTags.length} / 4</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {selectedTags
                .filter((t) => !PRESET_TAGS.includes(t))
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTag(tag)}
                    className="px-2.5 py-1 rounded-full bg-[#91A982] text-white text-[11px] font-semibold cursor-pointer"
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
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#91A982] text-white'
                        : 'bg-[#FAFAF6] text-[#687063] border border-[#E8EFE3] hover:bg-[#E8EFE3]/60'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-2 pt-1">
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
                className="flex-1 px-3.5 py-2 rounded-full bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[12px] text-[#42483F] outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                className="px-3.5 py-2 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[12px] font-semibold cursor-pointer"
              >
                添加
              </button>
            </div>
          </section>
        </div>

        {/* 底部发布按钮 */}
        <div className="px-4 py-3.5 border-t border-[#E8EFE3] bg-[#FAFAF6] shrink-0 pb-safe">
          <button
            type="button"
            onClick={handlePublish}
            disabled={uploading}
            className="w-full py-3 rounded-full bg-[#91A982] hover:bg-[#7F9870] active:scale-[0.99] text-white text-[14px] font-bold cursor-pointer transition-all shadow-[0_6px_18px_rgba(145,169,130,0.28)] disabled:opacity-50"
          >
            {challengeContext ? '发布帖子并参加大赛' : '发布厨房作品'}
          </button>
        </div>
      </div>
    </div>
  );
};
