import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info, Utensils, X, ZoomIn } from 'lucide-react';
import { getMeasureVisualInfo } from '../../data/mockData';
import { useDialogAccessibility } from '../../hooks/useDialogAccessibility';
import type { MeasureVisualType } from '../../types';

export interface MeasureVisualProps {
  friendlyUnit: string;
  standardUnit: string;
  amount: number;
  friendlyText: string;
  standardText: string;
  compact?: boolean;
  isSeasoning?: boolean;
  spoonCount?: number;
  spoonType?: 'tsp' | 'tbsp';
  gramHint?: string;
}

const COMPARISON_CAPTION: Record<MeasureVisualType, string> = {
  spoon: '对比家用标准调料勺',
  hand: '对比成年人掌心大小',
  fist: '对比成年人握拳大小',
  cup: '对比标准量杯/茶杯',
  pinch: '对比小调料勺精准量取',
  piece: '按整颗/根直观计数',
  bowl: '对比家用小饭碗',
};

/** 单个标准小勺/大勺迷你矢量图标（用于调料双标注勺子图示） */
const MiniSpoonIcon: React.FC<{
  spoonType: 'tsp' | 'tbsp';
  fillFraction?: number; // 0.25 ~ 1
}> = ({ spoonType, fillFraction = 1 }) => {
  const isTbsp = spoonType === 'tbsp';
  const w = isTbsp ? 22 : 18;
  const h = 16;
  const clamped = Math.max(0.25, Math.min(1, fillFraction));

  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 26 18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      {/* 勺柄 */}
      <path
        d="M14.5 9.2L23.5 5.4C24.4 5 25.1 5.9 24.6 6.7L15.4 11.4"
        fill={isTbsp ? '#FDF1E8' : '#E8EFE3'}
        stroke={isTbsp ? '#C8643B' : '#5B7350'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 勺肚外框 */}
      <ellipse
        cx="8.5"
        cy="10.2"
        rx={isTbsp ? 6.8 : 5.4}
        ry={isTbsp ? 4.5 : 3.6}
        fill="#FFFFFF"
        stroke={isTbsp ? '#C8643B' : '#5B7350'}
        strokeWidth="1.5"
      />
      {/* 勺内盛量填充（支持半勺/整勺视觉区分） */}
      <ellipse
        cx="8.5"
        cy="10.2"
        rx={(isTbsp ? 4.8 : 3.7) * Math.sqrt(clamped)}
        ry={(isTbsp ? 2.8 : 2.1) * Math.sqrt(clamped)}
        fill={isTbsp ? '#E99A68' : '#91A982'}
        fillOpacity={clamped < 0.75 ? 0.55 : 0.85}
      />
    </svg>
  );
};

function formatSpoonCountLabel(count: number, spoonType: 'tsp' | 'tbsp'): string {
  const unitName = spoonType === 'tbsp' ? '大勺' : '小勺';
  const rounded = Math.round(count * 4) / 4;
  if (rounded <= 0.25) return `1/4${unitName}`;
  if (Math.abs(rounded - 0.5) < 0.06) return `半${unitName}`;
  if (Math.abs(rounded - 0.75) < 0.06) return `3/4${unitName}`;
  if (Number.isInteger(rounded)) return `${rounded}${unitName}`;
  const whole = Math.floor(rounded);
  const frac = rounded - whole;
  if (Math.abs(frac - 0.25) < 0.06) return `${whole}.25${unitName}`;
  if (Math.abs(frac - 0.5) < 0.06) return `${whole}.5${unitName}`;
  if (Math.abs(frac - 0.75) < 0.06) return `${whole}.75${unitName}`;
  return `${Number(rounded.toFixed(2))}${unitName}`;
}

function inferSpoonMeta(
  friendlyUnit: string,
  friendlyText: string,
  spoonCount?: number,
  spoonType?: 'tsp' | 'tbsp'
): { count: number; type: 'tsp' | 'tbsp' } | null {
  const unitText = `${friendlyUnit} ${friendlyText}`;
  const hasSpoonKeyword = /(小勺|大勺|盐勺|瓷勺|汤匙|勺)/.test(unitText);
  if (spoonCount === undefined && !spoonType && !hasSpoonKeyword) {
    return null;
  }

  const resolvedType: 'tsp' | 'tbsp' =
    spoonType ?? (/(大勺|瓷勺|汤匙)/.test(unitText) ? 'tbsp' : 'tsp');

  if (typeof spoonCount === 'number' && Number.isFinite(spoonCount) && spoonCount > 0) {
    return { count: spoonCount, type: resolvedType };
  }

  if (/半/.test(friendlyText)) return { count: 0.5, type: resolvedType };
  const fracMatch = friendlyText.match(/(\d+)\s*\/\s*(\d+)/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den > 0 && num > 0) return { count: num / den, type: resolvedType };
  }
  const numMatch = friendlyText.match(/(\d+(?:\.\d+)?)/);
  if (numMatch) {
    const parsed = Number(numMatch[1]);
    if (Number.isFinite(parsed) && parsed > 0) return { count: parsed, type: resolvedType };
  }
  return { count: 1, type: resolvedType };
}

/** 渲染重复的勺子图标序列（最多展示 4 个图标，超出显示 ×N） */
const SpoonIconsStrip: React.FC<{ count: number; type: 'tsp' | 'tbsp' }> = ({ count, type }) => {
  const safe = Math.max(0.25, count);
  const fullCount = Math.floor(safe);
  const remainder = safe - fullCount;
  const maxVisualIcons = 4;

  if (safe > maxVisualIcons) {
    return (
      <span className="inline-flex items-center gap-0.5">
        <MiniSpoonIcon spoonType={type} fillFraction={1} />
        <span className="zf-num text-[10.5px] font-bold text-[#42483F]">
          ×{Number(safe.toFixed(1))}
        </span>
      </span>
    );
  }

  const icons: number[] = [];
  for (let i = 0; i < fullCount; i += 1) icons.push(1);
  if (remainder >= 0.18) icons.push(remainder);
  if (icons.length === 0) icons.push(0.5);

  return (
    <span className="inline-flex items-center gap-0.5">
      {icons.map((frac, idx) => (
        <MiniSpoonIcon key={idx} spoonType={type} fillFraction={frac} />
      ))}
    </span>
  );
};

interface MeasurePhotoRef {
  id: 'tsp' | 'tbsp' | 'bowl';
  src: string;
  title: string;
  spec: string;
  accentText: string;
  badgeBg: string;
}

const MEASURE_PHOTO_REFS: MeasurePhotoRef[] = [
  {
    id: 'tsp',
    src: '/assets/measure/spoon-tsp.png',
    title: '1 小勺',
    spec: '约 5 毫升',
    accentText: 'text-[#526A46]',
    badgeBg: 'bg-[#E8EFE3]',
  },
  {
    id: 'tbsp',
    src: '/assets/measure/spoon-tbsp.png',
    title: '1 大勺',
    spec: '约 15 毫升',
    accentText: 'text-[#9A4A20]',
    badgeBg: 'bg-[#FDF1E8]',
  },
  {
    id: 'bowl',
    src: '/assets/measure/bowl-ref.png',
    title: '1 小碗',
    spec: '约 250 毫升',
    accentText: 'text-[#526A46]',
    badgeBg: 'bg-[#E8EFE3]',
  },
];

/** 调料与常用量具高清实物参考卡片（1 小勺 / 1 大勺 / 1 小碗，支持点击放大预览） */
export const SeasoningSpoonGuideCard: React.FC<{ defaultExpanded?: boolean }> = ({
  defaultExpanded = true,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [failedIds, setFailedIds] = useState<Record<string, boolean>>({});
  const [previewItem, setPreviewItem] = useState<MeasurePhotoRef | null>(null);

  const previewDialogRef = useDialogAccessibility<HTMLDivElement>({
    open: Boolean(previewItem),
    onClose: () => setPreviewItem(null),
  });

  const renderFallbackIcon = (id: MeasurePhotoRef['id']) => {
    if (id === 'tsp') return <MiniSpoonIcon spoonType="tsp" fillFraction={1} />;
    if (id === 'tbsp') return <MiniSpoonIcon spoonType="tbsp" fillFraction={1} />;
    return <Utensils className="w-5 h-5 text-[#526A46]" aria-hidden="true" />;
  };

  return (
    <div className="rounded-[18px] bg-[#F7EFE8]/85 border border-[#E99A68]/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-full bg-[#FDF1E8] border border-[#E99A68]/40 text-[#9A4A20] flex items-center justify-center shrink-0">
            <Info className="w-3.5 h-3.5" />
          </span>
          <span className="text-[12.5px] font-bold text-[#42483F] truncate">
            量具实物对照
          </span>
        </div>
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#9A4A20] shrink-0">
          <span>{expanded ? '收起' : '展开'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-0.5 grid grid-cols-3 gap-2">
          {MEASURE_PHOTO_REFS.map((item) => {
            const isFailed = Boolean(failedIds[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!isFailed) setPreviewItem(item);
                }}
                aria-label={`查看大图：${item.title} ${item.spec}`}
                className="group bg-white rounded-[14px] p-2 border border-[#E8EFE3] hover:border-[#91A982]/60 flex flex-col items-center text-center gap-1.5 shadow-[0_2px_8px_rgba(66,72,63,0.03)] cursor-pointer transition-colors"
              >
                <div className="relative w-full aspect-square rounded-[10px] bg-[#FAFAF6] overflow-hidden flex items-center justify-center">
                  {isFailed ? (
                    <div className="w-full h-full flex items-center justify-center bg-[#E8EFE3]/55">
                      {renderFallbackIcon(item.id)}
                    </div>
                  ) : (
                    <>
                      <img
                        src={item.src}
                        alt={`${item.title} ${item.spec}`}
                        loading="lazy"
                        decoding="async"
                        onError={() =>
                          setFailedIds((prev) => ({ ...prev, [item.id]: true }))
                        }
                        className="w-full h-full object-contain p-1 transition-transform duration-200 group-hover:scale-105"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 right-1 w-5 h-5 rounded-full bg-white/85 text-[#526A46] flex items-center justify-center shadow-2xs opacity-80 group-hover:opacity-100"
                      >
                        <ZoomIn className="w-3 h-3" />
                      </span>
                    </>
                  )}
                </div>
                <div className="space-y-0.5">
                  <div className="text-[11.5px] font-bold text-[#42483F] leading-tight">
                    {item.title}
                  </div>
                  <div
                    className={`zf-num text-[10px] font-bold px-1.5 py-0.5 rounded-full inline-block leading-tight ${item.badgeBg} ${item.accentText}`}
                  >
                    {item.spec}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* 量具高清实拍大图预览弹层 */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-5 bg-[#42483F]/55 backdrop-blur-[2px] animate-zf-fade"
          onClick={() => setPreviewItem(null)}
        >
          <div
            ref={previewDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={`${previewItem.title} ${previewItem.spec}`}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[330px] bg-[#FAFAF6] rounded-[24px] border border-[#E8EFE3] shadow-2xl p-4 space-y-3 animate-zf-pop outline-none"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-bold text-[#42483F]">
                  {previewItem.title}
                </span>
                <span
                  className={`zf-num text-[11.5px] font-bold px-2.5 py-0.5 rounded-full ${previewItem.badgeBg} ${previewItem.accentText}`}
                >
                  {previewItem.spec}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="关闭大图预览"
                className="w-8 h-8 rounded-full bg-white border border-[#E8EFE3] text-[#42483F] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full aspect-square rounded-[18px] bg-white border border-[#E8EFE3] overflow-hidden flex items-center justify-center p-3">
              <img
                src={previewItem.src}
                alt={`${previewItem.title} ${previewItem.spec}`}
                className="w-full h-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const MeasureSvgIcon: React.FC<{ type: MeasureVisualType; size: number }> = ({ type, size }) => {
  const commonProps = {
    width: size,
    height: size,
    viewBox: '0 0 48 48',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true as const,
  };

  switch (type) {
    case 'spoon':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#E8EFE3"
            stroke="rgba(145,169,130,0.3)"
            strokeWidth="1.2"
          />
          <ellipse cx="17.5" cy="27.5" rx="10.5" ry="6.8" fill="#FFFFFF" stroke="#5B7350" strokeWidth="2" />
          <ellipse
            cx="17.5"
            cy="27.2"
            rx="7.5"
            ry="4.2"
            fill="#91A982"
            fillOpacity="0.28"
            stroke="#91A982"
            strokeWidth="1.2"
            strokeDasharray="2.5 2"
          />
          <path
            d="M27.2 25.5C31.5 23.8 35.6 19.8 39.2 14.8C40.4 13.1 42.4 14.3 41.3 16.3C38.1 22.1 33.4 26.7 27.6 28.4"
            fill="#FFFFFF"
            stroke="#5B7350"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M12.2 25.4C13.6 24.1 15.8 23.6 18 23.8" stroke="#E99A68" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'hand':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#FDF1E8"
            stroke="rgba(233,154,104,0.3)"
            strokeWidth="1.2"
          />
          <path
            d="M15.5 26V13.5C15.5 12.1 17.7 12.1 17.7 13.5V21.2M17.7 21.2V10.8C17.7 9.4 20.1 9.4 20.1 10.8V20.8M20.1 20.8V9.8C20.1 8.4 22.6 8.4 22.6 9.8V21.2M22.6 21.2V12.5C22.6 11.1 25 11.1 25 12.5V22.5M25 22.5L28.8 18.7C29.9 17.6 31.7 19.2 30.5 20.6L26.6 26.8C25.5 29.8 23.4 33.5 20.5 34.8H16.8C14.2 33.5 13 30.2 13 26.5V19.5C13 18.1 15.5 18.1 15.5 19.5"
            fill="#FFFFFF"
            stroke="#E99A68"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse
            cx="19.6"
            cy="27.2"
            rx="4.6"
            ry="3.9"
            fill="#91A982"
            fillOpacity="0.25"
            stroke="#5B7350"
            strokeWidth="1.4"
            strokeDasharray="2.2 1.8"
          />
          <path d="M34 15V33M32.3 15H35.7M32.3 33H35.7" stroke="#5B7350" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );

    case 'fist':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#E8EFE3"
            stroke="rgba(145,169,130,0.3)"
            strokeWidth="1.2"
          />
          <circle
            cx="24"
            cy="24"
            r="15.5"
            stroke="#91A982"
            strokeWidth="1.2"
            strokeDasharray="3 2.5"
            strokeOpacity="0.65"
          />
          <rect x="14" y="16.5" width="19.5" height="15.5" rx="6" fill="#FFFFFF" stroke="#5B7350" strokeWidth="1.9" />
          <path d="M18.8 16.8V23.2M23.6 16.8V23.2M28.4 16.8V23.2" stroke="#5B7350" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M15.2 25.5H24.2C25.8 25.5 26.8 24.3 26.8 22.8" stroke="#E99A68" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18.5 32.2V36.2M29 32.2V36.2" stroke="#5B7350" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'cup':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#E8EFE3"
            stroke="rgba(145,169,130,0.3)"
            strokeWidth="1.2"
          />
          <path
            d="M12.5 14H30.5L29 33.5C28.8 35.2 27.4 36.5 25.7 36.5H17.3C15.6 36.5 14.2 35.2 14 33.5L12.5 14Z"
            fill="#FFFFFF"
            stroke="#5B7350"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M14.2 21.5C16.8 20.1 19.6 22.7 22.4 21.4C24.8 20.3 27 21.3 28.9 21.7L28 33C27.9 34 27 34.8 26 34.8H17C16 34.8 15.1 34 15 33L14.2 21.5Z"
            fill="#91A982"
            fillOpacity="0.3"
          />
          <path
            d="M30.2 17.5H33.5C35.8 17.5 37.2 19.2 37.2 21.6C37.2 24.1 35.6 26 33.3 26H29.6"
            stroke="#5B7350"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path d="M17.5 18.5H21.2M17.8 23.2H22.2M18.2 28H21.2" stroke="#E99A68" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'pinch':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#FDF1E8"
            stroke="rgba(233,154,104,0.3)"
            strokeWidth="1.2"
          />
          <path
            d="M13 13.5C16.5 14.5 20.5 17.2 22.4 22.8C22.8 24 21.6 25.1 20.4 24.5C16.5 22.7 13.5 19.6 11.8 16"
            fill="#FFFFFF"
            stroke="#5B7350"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M35 13.5C31.5 14.5 27.5 17.2 25.6 22.8C25.2 24 26.4 25.1 27.6 24.5C31.5 22.7 34.5 19.6 36.2 16"
            fill="#FFFFFF"
            stroke="#5B7350"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="26.5" r="1.6" fill="#E99A68" />
          <circle cx="20.6" cy="30.6" r="1.4" fill="#91A982" />
          <circle cx="24.2" cy="32.4" r="1.7" fill="#E99A68" />
          <circle cx="27.6" cy="30.2" r="1.3" fill="#91A982" />
          <circle cx="23.8" cy="36.2" r="1.2" fill="#5B7350" />
        </svg>
      );

    case 'bowl':
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#E8EFE3"
            stroke="rgba(145,169,130,0.3)"
            strokeWidth="1.2"
          />
          <path
            d="M11.5 21.5C15 17.2 33 17.2 36.5 21.5"
            fill="#E99A68"
            fillOpacity="0.22"
            stroke="#E99A68"
            strokeWidth="1.5"
            strokeDasharray="2.5 2"
          />
          <path
            d="M9.5 22H38.5C38 29.4 32.6 34.4 24 34.4C15.4 34.4 10 29.4 9.5 22Z"
            fill="#FFFFFF"
            stroke="#5B7350"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M18 34.4L17 37.5H31L30 34.4" stroke="#5B7350" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 25.8H35" stroke="#91A982" strokeWidth="1.2" strokeOpacity="0.55" strokeLinecap="round" />
        </svg>
      );

    case 'piece':
    default:
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="#E8EFE3"
            stroke="rgba(145,169,130,0.3)"
            strokeWidth="1.2"
          />
          <ellipse cx="23.5" cy="26.5" rx="10.5" ry="9.2" fill="#FFFFFF" stroke="#5B7350" strokeWidth="1.9" />
          <path d="M23.5 17.2C23.5 13.8 25.8 11.4 29 11" stroke="#6E8760" strokeWidth="2" strokeLinecap="round" />
          <path
            d="M23.5 17.2C21.2 14.5 18.8 14 16.5 14.5C18.5 16.6 20.6 17.4 23.5 17.2Z"
            fill="#91A982"
            fillOpacity="0.35"
            stroke="#6E8760"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M17.5 23.2C18.2 21.5 19.6 20.5 21.2 20.2" stroke="#E99A68" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="35.5" cy="14.5" r="4" fill="#91A982" />
          <text x="35.5" y="17" textAnchor="middle" fontSize="7" fontWeight="700" fill="#FFFFFF">
            1
          </text>
        </svg>
      );
  }
};

export const MeasureVisual: React.FC<MeasureVisualProps> = ({
  friendlyUnit,
  standardUnit,
  amount,
  friendlyText,
  standardText,
  compact = false,
  isSeasoning = false,
  spoonCount,
  spoonType,
  gramHint,
}) => {
  const info = getMeasureVisualInfo(friendlyUnit, standardUnit, amount);
  const comparisonCaption = COMPARISON_CAPTION[info.type];
  const spoonMeta = inferSpoonMeta(friendlyUnit, friendlyText, spoonCount, spoonType);
  const showDualSeasoning = Boolean(isSeasoning || spoonMeta);

  // 调料双标注：勺子图标 + 勺数标签 + 明确克数/毫升数（彻底告别模糊“少许”）
  if (showDualSeasoning) {
    const resolvedSpoon = spoonMeta ?? { count: Math.max(0.5, amount / 5), type: 'tsp' as const };
    const spoonLabel = formatSpoonCountLabel(resolvedSpoon.count, resolvedSpoon.type);
    const weightBadge = standardText.startsWith('约') ? standardText : `约 ${standardText}`;
    const isTbsp = resolvedSpoon.type === 'tbsp';

    if (compact) {
      return (
        <div
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FDF1E8]/80 border border-[#E99A68]/30"
          title={gramHint || `${spoonLabel}（${weightBadge}）`}
        >
          <SpoonIconsStrip count={resolvedSpoon.count} type={resolvedSpoon.type} />
          <span className="zf-num text-[11.5px] font-bold text-[#42483F]">{spoonLabel}</span>
          <span className="zf-num text-[10.5px] font-semibold px-1.5 py-0.5 rounded-full bg-white text-[#A45D41] border border-[#E99A68]/25">
            {weightBadge}
          </span>
        </div>
      );
    }

    return (
      <div className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3]">
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {/* 视觉勺子图标组 */}
          <div
            className={`px-2 py-1 rounded-full border inline-flex items-center gap-1.5 shrink-0 ${
              isTbsp
                ? 'bg-[#FDF1E8] border-[#E99A68]/35'
                : 'bg-[#E8EFE3] border-[#91A982]/35'
            }`}
          >
            <SpoonIconsStrip count={resolvedSpoon.count} type={resolvedSpoon.type} />
            <span
              className={`zf-num text-[12px] font-bold leading-none ${
                isTbsp ? 'text-[#A45D41]' : 'text-[#5B7350]'
              }`}
            >
              {spoonLabel}
            </span>
          </div>

          {/* 明确克数/毫升数双标注徽章 */}
          <span className="zf-num text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-white text-[#42483F] border border-[#E8ECE4]">
            {weightBadge}
          </span>
        </div>

        <span className="text-[10px] font-medium text-[#8A9185] shrink-0 hidden sm:inline">
          {isTbsp ? '白瓷大勺' : '小调料勺'}
        </span>
      </div>
    );
  }

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[12px] bg-[#FAFAF6] border border-[#E8EFE3]"
        title={`${comparisonCaption} · ${info.referenceText}（${info.unitExplain}）`}
      >
        <div className="shrink-0">
          <MeasureSvgIcon type={info.type} size={28} />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="zf-num flex items-baseline gap-1.5">
            <span className="text-xs font-bold text-[#5B7350]">{friendlyText}</span>
            <span className="text-[10px] text-[#8A9185]">约 {standardText}</span>
          </div>
          <div className="text-[9.5px] truncate text-[#687063]">
            {comparisonCaption} · {info.referenceText}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] bg-[#FAFAF6] border border-[#E8EFE3]">
      <div className="shrink-0 flex flex-col items-center">
        <MeasureSvgIcon type={info.type} size={40} />
      </div>

      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="zf-num flex items-baseline gap-1.5 min-w-0">
            <span className="text-[13px] font-bold text-[#5B7350]">{friendlyText}</span>
            <span className="text-[10.5px] font-medium text-[#8A9185]">（约 {standardText}）</span>
          </div>
          <span className="text-[9.5px] font-semibold px-2 py-0.5 shrink-0 rounded-full bg-white text-[#5B7350] border border-[#E8EFE3]">
            {info.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] leading-snug">
          <span className="font-semibold text-[#42483F]">{comparisonCaption}</span>
          <span className="text-[#8A9185]">·</span>
          <span className="zf-num font-medium text-[#526A46]">{info.referenceText}</span>
        </div>
      </div>
    </div>
  );
};

export default MeasureVisual;
