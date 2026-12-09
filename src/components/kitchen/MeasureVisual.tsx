import React from 'react';
import { getMeasureVisualInfo } from '../../data/mockData';
import type { MeasureVisualType } from '../../types';

export interface MeasureVisualProps {
  friendlyUnit: string;
  standardUnit: string;
  amount: number;
  friendlyText: string;
  standardText: string;
  compact?: boolean;
}

const COMPARISON_CAPTION: Record<MeasureVisualType, string> = {
  spoon: '对比普通白瓷勺',
  hand: '对比成年人掌心大小',
  fist: '对比成年人握拳大小',
  cup: '对比标准量杯/茶杯',
  pinch: '对比拇指食指一撮',
  piece: '按整颗/根直观计数',
  bowl: '对比家用小饭碗',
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
      // 家用中式白瓷勺：椭圆勺肚 + 弧形勺柄 + 液面虚线参照
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--brand-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 勺肚阴影底 */}
          <ellipse
            cx="17.5"
            cy="27.5"
            rx="10.5"
            ry="6.8"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="2"
          />
          {/* 勺内八分满盛量示意 */}
          <ellipse
            cx="17.5"
            cy="27.2"
            rx="7.5"
            ry="4.2"
            fill="var(--brand)"
            fillOpacity="0.24"
            stroke="var(--brand)"
            strokeWidth="1.2"
            strokeDasharray="2.5 2"
          />
          {/* 弧形白瓷勺柄 */}
          <path
            d="M27.2 25.5C31.5 23.8 35.6 19.8 39.2 14.8C40.4 13.1 42.4 14.3 41.3 16.3C38.1 22.1 33.4 26.7 27.6 28.4"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 高光 */}
          <path
            d="M12.2 25.4C13.6 24.1 15.8 23.6 18 23.8"
            stroke="var(--accent)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'hand':
      // 成年人张开手掌 + 掌心虚线参照区（肉类/鱼块/鸡腿）
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--accent-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 手掌轮廓与五指 */}
          <path
            d="M15.5 26V13.5C15.5 12.1 17.7 12.1 17.7 13.5V21.2M17.7 21.2V10.8C17.7 9.4 20.1 9.4 20.1 10.8V20.8M20.1 20.8V9.8C20.1 8.4 22.6 8.4 22.6 9.8V21.2M22.6 21.2V12.5C22.6 11.1 25 11.1 25 12.5V22.5M25 22.5L28.8 18.7C29.9 17.6 31.7 19.2 30.5 20.6L26.6 26.8C25.5 29.8 23.4 33.5 20.5 34.8H16.8C14.2 33.5 13 30.2 13 26.5V19.5C13 18.1 15.5 18.1 15.5 19.5"
            fill="var(--bg-card)"
            stroke="var(--accent)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 掌心份量虚线椭圆参照 */}
          <ellipse
            cx="19.6"
            cy="27.2"
            rx="4.6"
            ry="3.9"
            fill="var(--brand)"
            fillOpacity="0.22"
            stroke="var(--brand-strong)"
            strokeWidth="1.4"
            strokeDasharray="2.2 1.8"
          />
          {/* 右下尺寸小标尺 */}
          <path
            d="M34 15V33M32.3 15H35.7M32.3 33H35.7"
            stroke="var(--brand-strong)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'fist':
      // 成年人握拳参照（中等个土豆/番茄/一握绿叶菜）
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--brand-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 外圈体积虚线参照 */}
          <circle
            cx="24"
            cy="24"
            r="15.5"
            stroke="var(--brand)"
            strokeWidth="1.2"
            strokeDasharray="3 2.5"
            strokeOpacity="0.65"
          />
          {/* 握拳主体 */}
          <rect
            x="14"
            y="16.5"
            width="19.5"
            height="15.5"
            rx="6"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.9"
          />
          {/* 指节分隔线 */}
          <path
            d="M18.8 16.8V23.2M23.6 16.8V23.2M28.4 16.8V23.2"
            stroke="var(--brand-strong)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          {/* 扣合拇指 */}
          <path
            d="M15.2 25.5H24.2C25.8 25.5 26.8 24.3 26.8 22.8"
            stroke="var(--accent)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* 手腕示意 */}
          <path
            d="M18.5 32.2V36.2M29 32.2V36.2"
            stroke="var(--brand-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'cup':
      // 标准量杯/茶杯（液体/水/牛奶/蛋壳量水）
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--brand-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 杯身 */}
          <path
            d="M12.5 14H30.5L29 33.5C28.8 35.2 27.4 36.5 25.7 36.5H17.3C15.6 36.5 14.2 35.2 14 33.5L12.5 14Z"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* 杯内液面波纹（约八分满） */}
          <path
            d="M14.2 21.5C16.8 20.1 19.6 22.7 22.4 21.4C24.8 20.3 27 21.3 28.9 21.7L28 33C27.9 34 27 34.8 26 34.8H17C16 34.8 15.1 34 15 33L14.2 21.5Z"
            fill="var(--brand)"
            fillOpacity="0.26"
          />
          {/* 杯把 */}
          <path
            d="M30.2 17.5H33.5C35.8 17.5 37.2 19.2 37.2 21.6C37.2 24.1 35.6 26 33.3 26H29.6"
            stroke="var(--brand-strong)"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          {/* 刻度线 */}
          <path
            d="M17.5 18.5H21.2M17.8 23.2H22.2M18.2 28H21.2"
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'pinch':
      // 拇指与食指轻捏一小撮调料 + 飘落细粒
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--accent-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 食指与拇指捏合 */}
          <path
            d="M13 13.5C16.5 14.5 20.5 17.2 22.4 22.8C22.8 24 21.6 25.1 20.4 24.5C16.5 22.7 13.5 19.6 11.8 16"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M35 13.5C31.5 14.5 27.5 17.2 25.6 22.8C25.2 24 26.4 25.1 27.6 24.5C31.5 22.7 34.5 19.6 36.2 16"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 捏起的细盐/调料颗粒 */}
          <circle cx="24" cy="26.5" r="1.6" fill="var(--accent)" />
          <circle cx="20.6" cy="30.6" r="1.4" fill="var(--brand)" />
          <circle cx="24.2" cy="32.4" r="1.7" fill="var(--accent)" />
          <circle cx="27.6" cy="30.2" r="1.3" fill="var(--brand)" />
          <circle cx="23.8" cy="36.2" r="1.2" fill="var(--brand-strong)" />
        </svg>
      );

    case 'bowl':
      // 家用四寸半饭碗（八分满虚线 + 碗足）
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--brand-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 碗内八分满盛物弧线 */}
          <path
            d="M11.5 21.5C15 17.2 33 17.2 36.5 21.5"
            fill="var(--accent)"
            fillOpacity="0.22"
            stroke="var(--accent)"
            strokeWidth="1.5"
            strokeDasharray="2.5 2"
          />
          {/* 碗身 */}
          <path
            d="M9.5 22H38.5C38 29.4 32.6 34.4 24 34.4C15.4 34.4 10 29.4 9.5 22Z"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* 碗足 */}
          <path
            d="M18 34.4L17 37.5H31L30 34.4"
            stroke="var(--brand-strong)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* 碗边花纹细线 */}
          <path
            d="M13 25.8H35"
            stroke="var(--brand)"
            strokeWidth="1.2"
            strokeOpacity="0.55"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'piece':
    default:
      // 整颗/整根食材直观计数参照 + 标尺括号
      return (
        <svg {...commonProps}>
          <rect
            x="3"
            y="3"
            width="42"
            height="42"
            rx="12"
            fill="var(--success-soft)"
            stroke="var(--border)"
            strokeWidth="1.2"
          />
          {/* 整颗/根果蔬造型 */}
          <ellipse
            cx="23.5"
            cy="26.5"
            rx="10.5"
            ry="9.2"
            fill="var(--bg-card)"
            stroke="var(--brand-strong)"
            strokeWidth="1.9"
          />
          <path
            d="M23.5 17.2C23.5 13.8 25.8 11.4 29 11"
            stroke="var(--success)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M23.5 17.2C21.2 14.5 18.8 14 16.5 14.5C18.5 16.6 20.6 17.4 23.5 17.2Z"
            fill="var(--success)"
            fillOpacity="0.35"
            stroke="var(--success)"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          {/* 高光与计数圆点 */}
          <path
            d="M17.5 23.2C18.2 21.5 19.6 20.5 21.2 20.2"
            stroke="var(--accent)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="35.5" cy="14.5" r="4" fill="var(--brand)" />
          <text
            x="35.5"
            y="17"
            textAnchor="middle"
            fontSize="7"
            fontWeight="700"
            fill="var(--text-on-brand, #FFFFFF)"
          >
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
}) => {
  const info = getMeasureVisualInfo(friendlyUnit, standardUnit, amount);
  const comparisonCaption = COMPARISON_CAPTION[info.type];

  if (compact) {
    return (
      <div
        className="inline-flex items-center gap-2 px-2 py-1"
        style={{
          backgroundColor: 'var(--bg-soft)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--r-btn)',
        }}
        title={`${comparisonCaption} · ${info.referenceText}（${info.unitExplain}）`}
      >
        <div className="shrink-0">
          <MeasureSvgIcon type={info.type} size={28} />
        </div>
        <div className="min-w-0 leading-tight">
          <div className="zf-num flex items-baseline gap-1.5">
            <span className="text-xs font-bold" style={{ color: 'var(--brand-strong)' }}>
              {friendlyText}
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              约 {standardText}
            </span>
          </div>
          <div className="text-[9.5px] truncate" style={{ color: 'var(--text-secondary)' }}>
            {comparisonCaption} · {info.referenceText}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2.5 px-2.5 py-2"
      style={{
        backgroundColor: 'var(--bg-soft)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--r-btn)',
      }}
    >
      {/* 定制 SVG 实物参照图示 */}
      <div className="shrink-0 flex flex-col items-center">
        <MeasureSvgIcon type={info.type} size={42} />
      </div>

      {/* 易懂份量 + 参照说明 */}
      <div className="flex-1 min-w-0 space-y-0.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="zf-num flex items-baseline gap-1.5 min-w-0">
            <span className="text-[13px] font-bold" style={{ color: 'var(--brand-strong)' }}>
              {friendlyText}
            </span>
            <span className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
              （约 {standardText}）
            </span>
          </div>
          <span
            className="text-[9.5px] font-semibold px-1.5 py-0.5 shrink-0"
            style={{
              backgroundColor: 'var(--bg-card)',
              color: 'var(--brand-strong)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-chip)',
            }}
          >
            {info.shortLabel}
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] leading-snug">
          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
            {comparisonCaption}
          </span>
          <span style={{ color: 'var(--text-muted)' }}>·</span>
          <span className="zf-num font-medium" style={{ color: 'var(--brand)' }}>
            {info.referenceText}
          </span>
        </div>

        <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
          {info.unitExplain}
        </p>
      </div>
    </div>
  );
};

export default MeasureVisual;
