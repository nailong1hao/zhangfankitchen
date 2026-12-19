import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  FileText,
  Hash,
  ImagePlus,
  Search,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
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
  const [recipePickerOpen, setRecipePickerOpen] = useState(false);
  const [recipeSearch, setRecipeSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dialogRef = useDialogAccessibility<HTMLDivElement>({
    open,
    onClose,
    disableEscapeClose: submitting,
  });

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
    setRecipePickerOpen(false);
    setRecipeSearch('');
  }, [open, initialDraft, challengeContext]);

  const selectedRecipe = useMemo(
    () => recipes.find((r) => r.id === recipeId) ?? null,
    [recipes, recipeId]
  );

  const filteredRecipes = useMemo(() => {
    const q = recipeSearch.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter((r) => {
      const ingredientText = r.ingredients.map((i) => i.name).join(' ');
      const haystack = `${r.name} ${r.subtitle} ${r.difficulty} ${r.tags.join(' ')} ${ingredientText}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [recipes, recipeSearch]);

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
    setRecipePickerOpen(false);
    setRecipeSearch('');
    const matched = recipes.find((r) => r.id === id);
    if (matched) {
      setArt(matched.art);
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
    void saveDraft({
      title: title.trim() || '未命名做饭灵感',
      content: content.trim() || '记录下今天想尝试的一道菜。',
      tags: selectedTags.length > 0 ? selectedTags : ['#掌饭打卡'],
      art,
      imageUrl: imageUrl || undefined,
      challengeId: activeChallengeId,
    })
      .then(() => {
        if (initialDraft) {
          void deleteDraft(initialDraft.id).catch(() => {});
        }
        onClose();
      })
      .catch(() => {
        // 保存失败保留当前编辑内容，错误提示由 AppContext 统一处理
      });
  };

  const handlePublish = async () => {
    if (submitting || uploading) return;
    if (!imageUrl) {
      showToast('请先从相册上传一张美食照片作为作品配图', 'warning');
      return;
    }
    if (
      imageUrl.startsWith('data:') &&
      !/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,/i.test(imageUrl)
    ) {
      showToast('当前图片格式暂不支持，请换用 JPG/PNG/WebP/GIF 图片', 'warning');
      return;
    }
    if (imageUrl.startsWith('data:') && imageUrl.length > 5 * 1024 * 1024) {
      showToast('图片体积过大，请换一张小一点的照片', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await Promise.resolve(
        addPost({
          title: title.trim(),
          content: content.trim(),
          tags: selectedTags.length > 0 ? selectedTags : ['#掌饭打卡'],
          art,
          imageUrl,
          recipeId: recipeId || undefined,
          challengeId: activeChallengeId,
        })
      );
      if (initialDraft) {
        void deleteDraft(initialDraft.id).catch(() => {});
      }
      onPublished?.();
      onClose();
    } catch {
      // 发布失败保留草稿与当前编辑内容，便于重试
    } finally {
      setSubmitting(false);
    }
  };

  const headerTitle = challengeContext
    ? '发帖参加美食大赛'
    : initialDraft
      ? '继续编辑草稿'
      : '发布厨房作品';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={submitting ? undefined : onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={headerTitle}
        tabIndex={-1}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title={headerTitle}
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
          {/* 参赛通道横幅 */}
          {challengeContext && (
            <div className="px-3.5 py-2.5 rounded-[18px] bg-[#FDF1E8] border border-[#E99A68]/40 text-[#9A4A20] text-[12px] font-bold flex items-center gap-2">
              <Trophy className="w-4 h-4 shrink-0 text-[#B55B27]" />
              <span className="truncate">正在参赛：{challengeContext.title}</span>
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
                  {uploading ? '正在处理照片…' : '点击上传美食实拍图'}
                </div>
              </button>
            )}
          </section>

          {/* 标题与正文卡片 */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label
                htmlFor="zf-publish-title"
                className="block text-[12.5px] font-bold text-[#42483F] mb-1.5"
              >
                作品标题（选填）
              </label>
              <input
                id="zf-publish-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={40}
                placeholder={
                  challengeContext
                    ? '例如：我的参赛作品——香浓热乎的秋日炖菜'
                    : '例如：第一次做番茄炒蛋居然没糊锅'
                }
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13.5px] text-[#42483F] placeholder:text-[#616A5D] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="zf-publish-content"
                className="block text-[12.5px] font-bold text-[#42483F] mb-1.5"
              >
                下厨记录与心得（选填）
              </label>
              <textarea
                id="zf-publish-content"
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                maxLength={240}
                placeholder="记录火候心得、味道惊喜，或邀请饭搭子一起支招…"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] placeholder:text-[#616A5D] leading-relaxed resize-none outline-none"
              />
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-[#42483F] mb-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#91A982]" />
                <span>关联同款食谱（可选）</span>
              </div>

              <div className="relative">
                <button
                  id="zf-publish-recipe"
                  type="button"
                  onClick={() => setRecipePickerOpen((v) => !v)}
                  aria-expanded={recipePickerOpen}
                  className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-left flex items-center justify-between gap-2 cursor-pointer outline-none"
                >
                  <span
                    className={`truncate ${
                      selectedRecipe ? 'text-[#42483F] font-medium' : 'text-[#616A5D]'
                    }`}
                  >
                    {selectedRecipe
                      ? `${selectedRecipe.name}（${selectedRecipe.cookTime}分钟 · ${selectedRecipe.difficulty}）`
                      : '暂不关联食谱'}
                  </span>
                  <span className="flex items-center gap-1 shrink-0">
                    {selectedRecipe && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label="清除关联食谱"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectRecipe('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.stopPropagation();
                            e.preventDefault();
                            handleSelectRecipe('');
                          }
                        }}
                        className="w-5 h-5 rounded-full bg-[#E8EFE3] text-[#5C6657] flex items-center justify-center hover:bg-[#DCE7D5]"
                      >
                        <X className="w-3 h-3" />
                      </span>
                    )}
                    <ChevronDown
                      className={`w-4 h-4 text-[#8A9185] transition-transform ${
                        recipePickerOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {recipePickerOpen && (
                  <div className="mt-2 rounded-[16px] border border-[#E8EFE3] bg-white overflow-hidden shadow-[0_8px_24px_rgba(66,72,63,0.08)]">
                    <div className="p-2 border-b border-[#E8EFE3] bg-[#FAFAF6]">
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-[#8A9185] absolute left-3 pointer-events-none" />
                        <input
                          type="text"
                          value={recipeSearch}
                          onChange={(e) => setRecipeSearch(e.target.value)}
                          placeholder="搜索食谱名称、食材或难度…"
                          autoFocus
                          className="w-full pl-8 pr-8 py-1.5 rounded-full bg-white border border-[#E8EFE3] focus:border-[#91A982] text-[12.5px] text-[#42483F] placeholder:text-[#8A9185] outline-none"
                        />
                        {recipeSearch && (
                          <button
                            type="button"
                            onClick={() => setRecipeSearch('')}
                            aria-label="清空搜索"
                            className="absolute right-2 w-5 h-5 rounded-full text-[#8A9185] hover:bg-[#E8EFE3] flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-[#F0F4ED] overscroll-contain">
                      <button
                        type="button"
                        onClick={() => handleSelectRecipe('')}
                        className={`w-full px-3.5 py-2.5 text-left text-[12.5px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          !recipeId
                            ? 'bg-[#EFF4EC] text-[#42483F] font-semibold'
                            : 'text-[#687063] hover:bg-[#FAFAF6]'
                        }`}
                      >
                        <span>暂不关联食谱</span>
                        {!recipeId && <Check className="w-4 h-4 text-[#5B7350] shrink-0" />}
                      </button>

                      {filteredRecipes.length === 0 ? (
                        <div className="px-3.5 py-4 text-center text-[12px] text-[#8A9185]">
                          没找到匹配「{recipeSearch.trim()}」的食谱
                        </div>
                      ) : (
                        filteredRecipes.map((r) => {
                          const active = r.id === recipeId;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => handleSelectRecipe(r.id)}
                              className={`w-full px-3.5 py-2.5 text-left text-[12.5px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#EFF4EC] text-[#42483F] font-semibold'
                                  : 'text-[#42483F] hover:bg-[#FAFAF6]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium">{r.name}</div>
                                <div className="text-[11px] text-[#8A9185] truncate">
                                  {r.cookTime}分钟 · {r.difficulty}
                                </div>
                              </div>
                              {active && <Check className="w-4 h-4 text-[#5B7350] shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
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
            onClick={() => void handlePublish()}
            disabled={uploading || submitting}
            className="w-full py-3 rounded-full bg-[#5B7350] hover:bg-[#4B6141] active:scale-[0.99] text-white text-[14px] font-bold cursor-pointer transition-all shadow-[0_6px_18px_rgba(91,115,80,0.28)] disabled:opacity-50"
          >
            {submitting
              ? '正在发布作品…'
              : challengeContext
                ? '发布帖子并参加大赛'
                : '发布厨房作品'}
          </button>
        </div>
      </div>
    </div>
  );
};
