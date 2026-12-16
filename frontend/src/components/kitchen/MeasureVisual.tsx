import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { getMeasureVisualInfo } from '../../data/mockData';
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
  if (Math.abs(frac - 0.5) < 0.06) return `${whole}.5${unitName}`;
  return `${Number(count.toFixed(1))}${unitName}`;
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

/** 调料与常用量具参考示例卡片（手持标准小勺 + 手持白瓷大勺 + 家用小饭碗对照） */
export const SeasoningSpoonGuideCard: React.FC<{ defaultExpanded?: boolean }> = ({
  defaultExpanded = true,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <div className="rounded-[18px] bg-[#F7EFE8]/85 border border-[#E99A68]/30 overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-full bg-[#FDF1E8] border border-[#E99A68]/40 text-[#C8643B] flex items-center justify-center shrink-0">
            <Info className="w-3.5 h-3.5" />
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-bold text-[#42483F] truncate">
              调料参考勺子与量具示例 · 勺碗克数一目了然
            </div>
            <div className="text-[10px] text-[#8A9185] truncate">
              手持参考勺子 + 家用小饭碗图示，告别模糊“少许/适量”
            </div>
          </div>
        </div>
        <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-[#A45D41] shrink-0">
          <span>{expanded ? '收起' : '看图示'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="px-3 pb-3 pt-0.5 space-y-2">
          {/* 第一行：手持小勺 vs 手持大勺 对比图示 */}
          <div className="grid grid-cols-2 gap-2">
            {/* 参考 1：手持标准小勺（盐勺/茶匙） */}
            <div className="bg-white rounded-[14px] p-2.5 border border-[#E8EFE3] flex flex-col items-center text-center gap-1.5 shadow-[0_2px_8px_rgba(66,72,63,0.03)]">
              <svg viewBox="0 0 116 68" className="w-full max-w-[116px] h-[64px]" fill="none" aria-hidden="true">
                {/* 柔绿卡片背景光斑 */}
                <ellipse cx="32" cy="34" rx="22" ry="15" fill="#E8EFE3" fillOpacity="0.6" />
                {/* 拿勺的手掌与四指（右侧握柄参照） */}
                <path
                  d="M72 20C78 16 88 15 97 19C104 22 108 29 106 37C104 44 96 47 86 45L71 40C67 38 66 33 69 29"
                  fill="#FDE8D7"
                  stroke="#C99874"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* 弯曲握柄的食指与中指 */}
                <path
                  d="M74 28C78 27 83 28 86 30M73 34C78 33 83 34 86 36"
                  stroke="#C99874"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
                {/* 小调料勺柄 */}
                <path
                  d="M39 30L81 21C84 20.4 85.4 23.8 82.6 25L41 35.5"
                  fill="#E8EFE3"
                  stroke="#5B7350"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* 压在勺柄上的大拇指 */}
                <path
                  d="M66 23C69 19 76 18 81 21C83 22.5 82 26 78 27L67 28C64.5 28 64 25 66 23Z"
                  fill="#FDE8D7"
                  stroke="#C99874"
                  strokeWidth="1.4"
                />
                {/* 小勺勺肚 */}
                <ellipse cx="27" cy="34" rx="14.5" ry="9.5" fill="#FFFFFF" stroke="#5B7350" strokeWidth="1.8" />
                <ellipse
                  cx="27"
                  cy="34"
                  rx="10"
                  ry="5.5"
                  fill="#91A982"
                  fillOpacity="0.34"
                  stroke="#91A982"
                  strokeWidth="1.1"
                  strokeDasharray="2 2"
                />
                {/* 底部真实尺寸标尺 */}
                <path d="M12.5 53H41.5M12.5 50V56M41.5 50V56" stroke="#6E8760" strokeWidth="1.2" strokeLinecap="round" />
                <text x="27" y="64" textAnchor="middle" fontSize="8" fill="#5B7350" fontWeight="700">
                  宽约 2.5cm
                </text>
              </svg>
              <div>
                <div className="text-[11.5px] font-bold text-[#42483F]">1 小勺（手持盐勺）</div>
                <div className="zf-num text-[10.5px] font-bold text-[#5B7350] mt-0.5">
                  约 5ml · 盐糖约 3–5g
                </div>
                <div className="text-[9.5px] text-[#8A9185] mt-0.5 leading-snug">
                  调料罐自带平口小勺，刮平即 1 小勺
                </div>
              </div>
            </div>

            {/* 参考 2：手持家用白瓷大勺 */}
            <div className="bg-white rounded-[14px] p-2.5 border border-[#E8EFE3] flex flex-col items-center text-center gap-1.5 shadow-[0_2px_8px_rgba(66,72,63,0.03)]">
              <svg viewBox="0 0 116 68" className="w-full max-w-[116px] h-[64px]" fill="none" aria-hidden="true">
                {/* 暖杏背景光斑 */}
                <ellipse cx="34" cy="33" rx="26" ry="17" fill="#FDF1E8" fillOpacity="0.85" />
                {/* 拿勺的手掌与手指（右侧握柄参照） */}
                <path
                  d="M75 18C81 14 91 14 99 18C106 21 110 28 108 36C106 43 98 46 88 44L73 39C69 37 68 32 71 28"
                  fill="#FDE8D7"
                  stroke="#C99874"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M77 27C81 26 86 27 89 29M76 33C81 32 86 33 89 35"
                  stroke="#C99874"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
                {/* 中式白瓷大勺柄 */}
                <path
                  d="M47 28L85 18C88.5 17 90.5 21 87.2 22.8L49 35"
                  fill="#FDF1E8"
                  stroke="#C8643B"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* 压在勺柄上的大拇指 */}
                <path
                  d="M68 21C71 17 78 16 83 19C85 20.5 84 24 80 25L69 26C66.5 26 66 23 68 21Z"
                  fill="#FDE8D7"
                  stroke="#C99874"
                  strokeWidth="1.4"
                />
                {/* 大勺勺肚 */}
                <ellipse cx="30" cy="33" rx="20" ry="12.5" fill="#FFFFFF" stroke="#C8643B" strokeWidth="1.9" />
                <ellipse
                  cx="30"
                  cy="33"
                  rx="14.5"
                  ry="8"
                  fill="#E99A68"
                  fillOpacity="0.32"
                  stroke="#E99A68"
                  strokeWidth="1.1"
                  strokeDasharray="2.2 2"
                />
                {/* 底部真实尺寸标尺 */}
                <path d="M10 53H50M10 50V56M50 50V56" stroke="#C8643B" strokeWidth="1.2" strokeLinecap="round" />
                <text x="30" y="64" textAnchor="middle" fontSize="8" fill="#A45D41" fontWeight="700">
                  宽约 4.5cm
                </text>
              </svg>
              <div>
                <div className="text-[11.5px] font-bold text-[#42483F]">1 大勺（手持白瓷勺）</div>
                <div className="zf-num text-[10.5px] font-bold text-[#C8643B] mt-0.5">
                  约 15ml · 酱料约 12–15g
                </div>
                <div className="text-[9.5px] text-[#8A9185] mt-0.5 leading-snug">
                  喝汤白瓷勺盛八九分满，1 大勺 ≈ 3 小勺
                </div>
              </div>
            </div>
          </div>

          {/* 第二行第 3 项：家用小饭碗量具参考 */}
          <div className="bg-white rounded-[14px] px-3 py-2.5 border border-[#E8EFE3] flex items-center gap-3 shadow-[0_2px_8px_rgba(66,72,63,0.03)]">
            <svg viewBox="0 0 76 54" className="w-[64px] h-[46px] shrink-0" fill="none" aria-hidden="true">
              <ellipse cx="38" cy="46" rx="22" ry="4" fill="#E8EFE3" />
              {/* 八分满水位/米饭虚线 */}
              <path
                d="M15 22C22 16 54 16 61 22"
                fill="#91A982"
                fillOpacity="0.22"
                stroke="#6E8760"
                strokeWidth="1.3"
                strokeDasharray="2.5 2"
              />
              {/* 碗身 */}
              <path
                d="M11 22H65C64 34 55 41 38 41C21 41 12 34 11 22Z"
                fill="#FAFAF6"
                stroke="#5B7350"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              {/* 碗身青釉花纹线 */}
              <path d="M18 28.5H58" stroke="#E99A68" strokeWidth="1.4" strokeOpacity="0.65" strokeLinecap="round" />
              {/* 碗足 */}
              <path d="M28 41L26.5 46H49.5L48 41" stroke="#5B7350" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              {/* 口径标尺 */}
              <path d="M11 10H65M11 7.5V12.5M65 7.5V12.5" stroke="#91A982" strokeWidth="1.1" strokeLinecap="round" />
              <text x="38" y="8" textAnchor="middle" fontSize="6.8" fill="#5B7350" fontWeight="700">
                约 11.5cm
              </text>
            </svg>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[12px] font-bold text-[#42483F]">1 家用小饭碗</span>
                <span className="zf-num text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#E8EFE3] text-[#5B7350]">
                  约 200–250ml
                </span>
              </div>
              <p className="text-[10px] text-[#687063] mt-0.5 leading-snug">
                普通四寸半饭碗八分满：炖汤加 1 碗清水约 220ml，盛 1 碗熟米饭约 150g
              </p>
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
          <span className="zf-num font-medium text-[#6E8760]">{info.referenceText}</span>
        </div>

        <p className="text-[10px] leading-snug text-[#8A9185]">{info.unitExplain}</p>
      </div>
    </div>
  );
};

export default MeasureVisual;
