import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { readAndCompressImage } from '../../utils/imageUpload';

export interface CheckInModalProps {
  open: boolean;
  onClose: () => void;
  defaultRecipeId?: string;
  taskHint?: string;
}

const MOOD_EMOJIS = ['😄', '😌', '🎉', '😋', '💪'];

export const CheckInModal: React.FC<CheckInModalProps> = ({
  open,
  onClose,
  defaultRecipeId,
  taskHint,
}) => {
  const { recipes, addCheckIn, showToast } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [recipeId, setRecipeId] = useState(defaultRecipeId || recipes[0]?.id || 'r-tomato-egg');
  const [mood, setMood] = useState('😄');
  const [note, setNote] = useState('');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRecipeId(defaultRecipeId || recipes[0]?.id || 'r-tomato-egg');
    setMood('😄');
    setNote('');
    setImageUrl('');
  }, [open, defaultRecipeId, recipes]);

  if (!open) return null;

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = recipes.find((r) => r.id === recipeId) ?? recipes[0];
    if (!matched) return;
    addCheckIn({
      recipeId: matched.id,
      recipeName: matched.name,
      art: matched.art,
      imageUrl: imageUrl || undefined,
      note: note.trim() || `完成「${matched.name}」下厨打卡，今天也好好吃饭了！`,
      moodEmoji: mood,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-zf-fade"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.48)' }}
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full sm:max-w-[396px] max-h-[88vh] flex flex-col zf-modal overflow-hidden animate-zf-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <div className="zf-eyebrow">COOKING LOG</div>
            <h3 className="text-[15.5px] font-bold zf-display mt-0.5" style={{ color: 'var(--text-primary)' }}>
              记录今日下厨打卡
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭打卡弹窗"
            className="w-8 h-8 flex items-center justify-center cursor-pointer zf-btn-secondary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 表单内容 */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 no-scrollbar">
          {taskHint && (
            <div
              className="px-3 py-2 text-[11.5px] leading-relaxed border-l-2"
              style={{
                backgroundColor: 'var(--bg-soft)',
                borderColor: 'var(--brand)',
                color: 'var(--text-secondary)',
              }}
            >
              {taskHint}
            </div>
          )}

          {/* 上传食物实拍图 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[12px] font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                <Camera className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
                上传食物实拍图（推荐）
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="w-3 h-3" /> 移除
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
              <div
                className="relative overflow-hidden border group"
                style={{
                  borderColor: 'var(--border-strong)',
                  borderRadius: 'var(--r-media)',
                }}
              >
                <img
                  src={imageUrl}
                  alt="打卡食物预览"
                  className="w-full h-40 object-cover block"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-2 right-2 px-2.5 py-1 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: 'rgba(20, 18, 16, 0.72)',
                    color: '#FFFFFF',
                    borderRadius: 'var(--r-btn)',
                  }}
                >
                  <Camera className="w-3 h-3" /> 更换照片
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="w-full py-6 px-4 border border-dashed flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-soft)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: 'var(--r-media)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ImagePlus className="w-6 h-6" style={{ color: 'var(--brand)' }} />
                <span className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {uploading ? '正在处理照片…' : '从相册上传你做的食物照片'}
                </span>
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  记录今天热气腾腾的成果（不上传将使用默认菜品封面）
                </span>
              </button>
            )}
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              今天做了哪道菜？
            </label>
            <select
              value={recipeId}
              onChange={(e) => setRecipeId(e.target.value)}
              className="w-full px-3 py-2 text-[13px] zf-input"
            >
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              下厨心情
            </label>
            <div className="flex gap-2">
              {MOOD_EMOJIS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className="w-9 h-9 text-base flex items-center justify-center cursor-pointer"
                  style={{
                    borderRadius: 'var(--r-btn)',
                    backgroundColor: mood === m ? 'var(--brand-soft)' : 'var(--bg-soft)',
                    border: `var(--border-w) solid ${mood === m ? 'var(--brand)' : 'var(--border)'}`,
                  }}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              打卡笔记
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="记录今天的味道与心得…"
              className="w-full px-3 py-2 text-[13px] resize-none zf-input"
            />
          </div>
        </div>

        {/* 底部提交 */}
        <div
          className="px-5 py-3.5 border-t shrink-0 pb-safe"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-page)' }}
        >
          <button
            type="submit"
            disabled={uploading}
            className="w-full py-2.5 text-[13.5px] zf-btn-primary cursor-pointer"
          >
            完成打卡 · 勋章进度 +1
          </button>
        </div>
      </form>
    </div>
  );
};
