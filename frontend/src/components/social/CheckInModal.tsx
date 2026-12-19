import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import { readAndCompressImage } from '../../utils/imageUpload';
import { SubPageHeader } from '../common/SubPageHeader';
import {
  MoodBadge,
  MOOD_VISUAL_META,
  normalizeMoodId,
  type CanonicalMoodId,
} from '../common/MoodFaceIcon';

export interface CheckInModalProps {
  open: boolean;
  onClose: () => void;
  defaultRecipeId?: string;
  taskHint?: string;
}

const CHECKIN_MOOD_CHOICES: Array<{
  id: CanonicalMoodId;
  label: string;
  emoji: string;
}> = [
  { id: 'happy', label: MOOD_VISUAL_META.happy.label, emoji: '😄' },
  { id: 'calm', label: MOOD_VISUAL_META.calm.label, emoji: '😌' },
  { id: 'excited', label: MOOD_VISUAL_META.excited.label, emoji: '🎉' },
  { id: 'tired', label: MOOD_VISUAL_META.tired.label, emoji: '🥱' },
  { id: 'down', label: MOOD_VISUAL_META.down.label, emoji: '😔' },
  { id: 'irritable', label: MOOD_VISUAL_META.irritable.label, emoji: '😤' },
];

export const CheckInModal: React.FC<CheckInModalProps> = ({
  open,
  onClose,
  defaultRecipeId,
  taskHint,
}) => {
  const { recipes, selectedMoodId, addCheckIn, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [recipeId, setRecipeId] = useState(defaultRecipeId || recipes[0]?.id || 'r-tomato-egg');
  const [moodId, setMoodId] = useState<CanonicalMoodId>(() => normalizeMoodId(selectedMoodId));
  const [note, setNote] = useState('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const dialogRef = useDialogAccessibility<HTMLFormElement>({
    open,
    onClose,
    disableEscapeClose: submitting,
  });

  // 仅在弹窗从关闭变为打开时重置表单；打开期间 recipes / 心情等数据刷新不应清空已填写的备注和配图
  const prevOpenRef = useRef(false);
  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (!open || wasOpen) return;
    setRecipeId(defaultRecipeId || recipes[0]?.id || 'r-tomato-egg');
    setMoodId(normalizeMoodId(selectedMoodId));
    setNote('');
    setImageUrl('');
    setSubmitting(false);
  }, [open, defaultRecipeId, recipes, selectedMoodId]);

  if (!open) return null;

  const selectedMoodChoice =
    CHECKIN_MOOD_CHOICES.find((m) => m.id === moodId) ?? CHECKIN_MOOD_CHOICES[0];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await readAndCompressImage(file, 840, 0.78);
      setImageUrl(dataUrl);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '图片读取失败，请重试', 'warning');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || uploading) return;
    const matched = recipes.find((r) => r.id === recipeId) ?? recipes[0];
    if (!matched) return;
    setSubmitting(true);
    try {
      await Promise.resolve(
        addCheckIn({
          recipeId: matched.id,
          recipeName: matched.name,
          art: matched.art,
          imageUrl: imageUrl || undefined,
          note: note.trim() || `完成「${matched.name}」下厨打卡，今天也好好吃饭了！`,
          moodId: selectedMoodChoice.id,
          moodLabel: selectedMoodChoice.label,
          moodEmoji: selectedMoodChoice.emoji,
        })
      );
      onClose();
    } catch {
      // 保留表单便于重试（错误提示由 AppContext 负责）
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center sm:p-4 bg-[#42483F]/35 backdrop-blur-[2px] animate-zf-fade"
      onClick={submitting ? undefined : onClose}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="记录今日下厨打卡"
        tabIndex={-1}
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full h-full sm:max-w-[430px] sm:h-[min(860px,calc(100dvh-32px))] sm:rounded-[38px] sm:border-[6px] sm:border-white bg-[#FAFAF6] flex flex-col overflow-hidden animate-zf-pop shadow-2xl outline-none overscroll-contain"
        onClick={(e) => e.stopPropagation()}
      >
        <SubPageHeader
          title="记录今日下厨打卡"
          onBack={onClose}
        />

        {/* 表单内容 */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 no-scrollbar">
          {taskHint && (
            <div className="px-3.5 py-2.5 rounded-[16px] bg-[#E8EFE3]/80 border border-[#91A982]/25 text-[12px] text-[#5B7350] leading-relaxed">
              {taskHint}
            </div>
          )}

          {/* 下厨心情表情选择（写入 moodId / moodLabel） */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-bold text-[#42483F]">今日下厨心情</label>
              <span className="text-[11.5px] font-semibold text-[#6E8760]">
                当前：{selectedMoodChoice.label}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {CHECKIN_MOOD_CHOICES.map((choice) => {
                const active = moodId === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => setMoodId(choice.id)}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-[16px] cursor-pointer transition-all ${
                      active
                        ? 'bg-[#E8EFE3]/85 ring-1 ring-[#91A982]'
                        : 'bg-[#FAFAF6] hover:bg-[#E8EFE3]/45'
                    }`}
                  >
                    <MoodBadge mood={choice.id} size="sm" selected={active} />
                    <span
                      className={`text-[10.5px] leading-none ${
                        active ? 'font-bold text-[#42483F]' : 'font-medium text-[#8A9185]'
                      }`}
                    >
                      {choice.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 上传食物实拍图 */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[13px] font-bold text-[#42483F] flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-[#91A982]" />
                <span>上传食物实拍图（推荐）</span>
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[11.5px] font-medium text-[#D96B52] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>移除</span>
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {imageUrl ? (
              <div className="relative rounded-[16px] overflow-hidden border border-[#E8EFE3]">
                <img
                  src={imageUrl}
                  alt="打卡食物预览"
                  className="w-full h-44 object-cover block"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2.5 right-2.5 px-3 py-1.5 rounded-full bg-[#42483F]/75 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                  <span>更换照片</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full py-6 px-4 rounded-[16px] border border-dashed border-[#91A982]/45 bg-[#FAFAF6] hover:bg-[#E8EFE3]/45 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <div className="w-10 h-10 rounded-full bg-[#E8EFE3] text-[#6E8760] flex items-center justify-center">
                  <ImagePlus className="w-5 h-5" />
                </div>
                <span className="text-[12.5px] font-bold text-[#42483F]">
                  {uploading ? '正在处理照片…' : '上传食物照片'}
                </span>
              </button>
            )}
          </section>

          {/* 菜品与笔记 */}
          <section className="bg-white rounded-[20px] p-4 border border-[#E8EFE3] space-y-3.5">
            <div>
              <label
                htmlFor="zf-checkin-recipe"
                className="block text-[12.5px] font-bold text-[#42483F] mb-1.5"
              >
                今天做了哪道菜？
              </label>
              <select
                id="zf-checkin-recipe"
                value={recipeId}
                onChange={(e) => setRecipeId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] outline-none"
              >
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="zf-checkin-note"
                className="block text-[12.5px] font-bold text-[#42483F] mb-1.5"
              >
                打卡笔记
              </label>
              <textarea
                id="zf-checkin-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="记录今天的味道、火候心得与小确幸…"
                className="w-full px-3.5 py-2.5 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3] focus:border-[#91A982] text-[13px] text-[#42483F] placeholder:text-[#616A5D] resize-none outline-none leading-relaxed"
              />
            </div>
          </section>
        </div>

        {/* 底部提交 */}
        <div className="px-4 py-3.5 border-t border-[#E8EFE3] bg-[#FAFAF6] shrink-0 pb-safe">
          <button
            type="submit"
            disabled={uploading || submitting}
            className="w-full py-3 rounded-full bg-[#5B7350] hover:bg-[#4B6141] active:scale-[0.99] text-white text-[14px] font-bold cursor-pointer transition-all shadow-[0_6px_18px_rgba(91,115,80,0.28)] disabled:opacity-50"
          >
            {submitting ? '正在保存打卡…' : '完成今日下厨打卡'}
          </button>
        </div>
      </form>
    </div>
  );
};
