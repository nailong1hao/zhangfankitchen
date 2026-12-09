import React from 'react';
import { X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export type GameCookware = '炒锅' | '汤锅' | '烤箱';

interface CookwareIllustrationProps {
  cookware: GameCookware;
  droppedItems: Array<{ name: string; emoji: string }>;
  isCooking: boolean;
  onRemoveItem?: (name: string) => void;
  compact?: boolean;
}

const COOKWARE_CODE: Record<GameCookware, string> = {
  炒锅: 'TOOL / WOK-01',
  汤锅: 'TOOL / POT-02',
  烤箱: 'TOOL / OVEN-03',
};

export const CookwareIllustration: React.FC<CookwareIllustrationProps> = ({
  cookware,
  droppedItems,
  isCooking,
  onRemoveItem,
  compact = false,
}) => {
  const { currentTheme } = useApp();
  const isDark = Boolean(currentTheme.isDark);

  return (
    <div
      className={`relative w-full flex flex-col items-center justify-center select-none ${
        compact ? 'py-0.5' : 'py-1.5'
      }`}
    >
      {/* 极简工业设计器皿线稿舞台 */}
      <div
        className={`relative w-full ${
          compact ? 'max-w-[210px] h-[114px]' : 'max-w-[272px] h-[160px]'
        }`}
      >
        <svg viewBox="0 0 280 172" className="w-full h-full block" aria-label={cookware}>
          {/* 细线画框参考线 */}
          <line x1="16" y1="14" x2="264" y2="14" stroke="var(--text-primary)" strokeWidth="0.6" strokeOpacity="0.16" />
          <line x1="16" y1="158" x2="264" y2="158" stroke="var(--text-primary)" strokeWidth="0.6" strokeOpacity="0.16" />

          {/* 工程编号眉标 */}
          <text
            x="260"
            y="25"
            textAnchor="end"
            fontSize="7.5"
            fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            letterSpacing="1.2"
            fill="var(--text-muted)"
          >
            {COOKWARE_CODE[cookware]}
          </text>

          {/* 柔和几何托底色块 */}
          <rect x="34" y="24" width="84" height="122" fill="var(--bg-soft)" opacity="0.72" />

          {/* 细线热气 */}
          <g
            stroke="var(--brand)"
            strokeWidth="1.4"
            fill="none"
            opacity={isCooking ? 0.85 : droppedItems.length > 0 ? 0.36 : 0.14}
            className={isCooking ? 'animate-pulse' : ''}
          >
            <path d="M114 40 Q110 29 115 19" />
            <path d="M140 35 Q136 24 141 14" />
            <path d="M166 40 Q162 29 167 19" />
          </g>

          {cookware === '炒锅' && (
            <g>
              {/* 直线斜木柄 */}
              <path
                d="M210 82 L262 66 L264 73 L212 91 Z"
                fill="var(--brand-soft)"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
                strokeLinejoin="miter"
              />
              {/* 左侧单线辅耳 */}
              <path
                d="M70 84 L54 84 L54 93 L70 93"
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.5"
              />
              {/* 铸铁炒锅器身 */}
              <path
                d="M68 84 Q78 140 140 140 Q202 140 212 84 Z"
                fill={isDark ? '#273652' : 'var(--surface-contrast)'}
                fillOpacity="0.92"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              {/* 器皿高光单线 */}
              <path
                d="M86 102 Q97 128 134 131"
                fill="none"
                stroke="var(--bg-card)"
                strokeWidth="1.3"
                strokeOpacity="0.45"
              />
              {/* 锅口双椭圆线 */}
              <ellipse
                cx="140"
                cy="84"
                rx="72"
                ry="18"
                fill="var(--bg-card)"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              <ellipse
                cx="140"
                cy="85"
                rx="62"
                ry="13"
                fill={isCooking ? 'var(--brand-soft)' : 'var(--bg-soft)'}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              {/* 极简灶台火线 */}
              <g
                stroke={isCooking ? 'var(--brand)' : 'var(--text-muted)'}
                strokeWidth="1.5"
                fill="none"
                opacity={isCooking ? 0.95 : 0.45}
                className={isCooking ? 'animate-pulse' : ''}
              >
                <line x1="94" y1="148" x2="186" y2="148" />
                <path d="M114 148 L119 140 L124 148" />
                <path d="M135 148 L140 138 L145 148" />
                <path d="M156 148 L161 140 L166 148" />
              </g>
            </g>
          )}

          {cookware === '汤锅' && (
            <g>
              {/* 极简矩形双耳 */}
              <path
                d="M72 82 L56 82 L56 96 L73 96"
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              <path
                d="M208 82 L224 82 L224 96 L207 96"
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              {/* 直壁珐琅炖锅主体 */}
              <path
                d="M72 72 L75 134 Q77 142 140 142 Q203 142 205 134 L208 72 Z"
                fill="var(--brand)"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              {/* 垂直装饰线 */}
              <line x1="90" y1="86" x2="90" y2="132" stroke="#FFFFFF" strokeWidth="1.2" strokeOpacity="0.32" />
              {/* 锅口 */}
              <ellipse
                cx="140"
                cy="72"
                rx="68"
                ry="16"
                fill="var(--bg-card)"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              <ellipse
                cx="140"
                cy="73"
                rx="58"
                ry="11"
                fill={isCooking ? 'var(--accent-soft)' : 'var(--bg-soft)'}
                stroke="var(--border-strong)"
                strokeWidth="1"
              />
              {/* 极简锅盖斜影 */}
              <line x1="184" y1="49" x2="220" y2="59" stroke="var(--text-primary)" strokeWidth="1.5" />
              <rect
                x="198"
                y="45"
                width="10"
                height="4"
                transform="rotate(15 203 47)"
                fill="var(--brand)"
                stroke="var(--text-primary)"
                strokeWidth="1.1"
              />
              {/* 底座热源线 */}
              <g
                stroke={isCooking ? 'var(--brand)' : 'var(--text-muted)'}
                strokeWidth="1.5"
                opacity={isCooking ? 0.95 : 0.4}
                className={isCooking ? 'animate-pulse' : ''}
              >
                <line x1="100" y1="150" x2="180" y2="150" />
                <line x1="116" y1="146" x2="164" y2="146" />
              </g>
            </g>
          )}

          {cookware === '烤箱' && (
            <g>
              {/* 工业极简烤箱本体 */}
              <rect
                x="56"
                y="44"
                width="168"
                height="98"
                rx="3"
                fill="var(--bg-card)"
                stroke="var(--text-primary)"
                strokeWidth="1.6"
              />
              {/* 顶部控制横带 */}
              <line x1="56" y1="56" x2="224" y2="56" stroke="var(--border-strong)" strokeWidth="1" />
              {/* 玻璃视窗 */}
              <rect
                x="68"
                y="64"
                width="108"
                height="66"
                rx="2"
                fill={isCooking ? 'var(--brand-soft)' : 'var(--bg-soft)'}
                stroke="var(--text-primary)"
                strokeWidth="1.3"
              />
              {/* 发热管细线 */}
              <line
                x1="76"
                y1="72"
                x2="168"
                y2="72"
                stroke={isCooking ? 'var(--danger)' : 'var(--text-muted)'}
                strokeWidth="1.8"
                opacity={isCooking ? 0.9 : 0.35}
              />
              {/* 烤架细线 */}
              <line x1="74" y1="114" x2="170" y2="114" stroke="var(--text-primary)" strokeWidth="1.5" />
              {/* 右侧机械旋钮 */}
              <circle cx="199" cy="80" r="9.5" fill="var(--bg-soft)" stroke="var(--text-primary)" strokeWidth="1.4" />
              <line x1="199" y1="80" x2="204" y2="75" stroke="var(--brand)" strokeWidth="1.6" />
              <circle cx="199" cy="108" r="9.5" fill="var(--bg-soft)" stroke="var(--text-primary)" strokeWidth="1.4" />
              <line x1="199" y1="108" x2="199" y2="101" stroke="var(--text-primary)" strokeWidth="1.5" />
              {/* 矩形状态灯 */}
              <rect
                x="194"
                y="126"
                width="10"
                height="4"
                fill={isCooking ? 'var(--brand)' : 'var(--success)'}
              />
              {/* 底部脚垫 */}
              <rect x="70" y="142" width="16" height="5" fill="var(--text-primary)" />
              <rect x="194" y="142" width="16" height="5" fill="var(--text-primary)" />
            </g>
          )}
        </svg>

        {/* 落入锅中/烤盘上的利落食材微标 */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 flex items-center justify-center flex-wrap gap-1 max-w-[168px] pointer-events-auto ${
            cookware === '烤箱'
              ? 'top-[54%] -translate-y-1/2 -ml-4'
              : cookware === '汤锅'
                ? 'top-[42%] -translate-y-1/2'
                : 'top-[46%] -translate-y-1/2'
          }`}
        >
          {droppedItems.length === 0 ? (
            <span
              className="text-[10px] font-medium px-2 py-0.5 tracking-wide"
              style={{
                backgroundColor: 'var(--bg-card)',
                color: 'var(--text-muted)',
                border: '1px dashed var(--border-strong)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              点选食材入锅
            </span>
          ) : (
            droppedItems.slice(0, 4).map((item) => (
              <div
                key={item.name}
                className="relative inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 text-[10px] font-semibold"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  color: 'var(--text-primary)',
                  border: 'var(--border-w) solid var(--border-strong)',
                  borderRadius: 'var(--r-chip)',
                }}
              >
                <button
                  type="button"
                  title={`移除 ${item.name}`}
                  aria-label={`移除锅中食材 ${item.name}`}
                  onClick={() => onRemoveItem?.(item.name)}
                  className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                  style={{
                    backgroundColor: 'var(--danger)',
                    color: 'var(--text-on-brand, #FFFFFF)',
                    borderRadius: '9999px',
                  }}
                >
                  <X className="w-2.5 h-2.5" strokeWidth={2.8} />
                </button>
                <span className="leading-none">{item.emoji}</span>
                <span className="whitespace-nowrap">{item.name}</span>
              </div>
            ))
          )}
          {droppedItems.length > 4 && (
            <span
              className="zf-num text-[10px] font-bold px-1.5 py-0.5"
              style={{
                backgroundColor: 'var(--brand)',
                color: 'var(--text-on-brand, #FFFFFF)',
                borderRadius: 'var(--r-chip)',
              }}
            >
              +{droppedItems.length - 4}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
