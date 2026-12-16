import React from 'react';
import { X } from 'lucide-react';

export type GameCookware = '炒锅' | '汤锅' | '烤箱';

interface CookwareIllustrationProps {
  cookware: GameCookware;
  droppedItems: Array<{ name: string; emoji: string }>;
  isCooking: boolean;
  onRemoveItem?: (name: string) => void;
  compact?: boolean;
}

/** 软萌奶油黏土质感厨具插画（烤箱 / 炒锅 / 汤锅），与 zhangfan-chef 风格统一 */
export const CookwareIllustration: React.FC<CookwareIllustrationProps> = ({
  cookware,
  droppedItems,
  isCooking,
  onRemoveItem,
  compact = false,
}) => {
  return (
    <div
      className={`relative w-full flex flex-col items-center justify-center select-none ${
        compact ? 'py-0.5' : 'py-1.5'
      }`}
    >
      <div
        className={`relative w-full flex items-center justify-center ${
          compact ? 'max-w-[204px] h-[116px]' : 'max-w-[260px] h-[158px]'
        }`}
      >
        {/* 柔和热气与光晕 */}
        <svg viewBox="0 0 240 160" className="w-full h-full block" aria-label={cookware}>
          <defs>
            {/* 烤箱渐变 */}
            <linearGradient id="zfOvenTop" x1="48" y1="26" x2="180" y2="54" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5F3EC" />
              <stop offset="100%" stopColor="#E4E0D4" />
            </linearGradient>
            <linearGradient id="zfOvenFront" x1="44" y1="48" x2="148" y2="132" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ECE9DF" />
              <stop offset="100%" stopColor="#D7D2C5" />
            </linearGradient>
            <linearGradient id="zfOvenSide" x1="146" y1="36" x2="202" y2="124" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DCD7CA" />
              <stop offset="100%" stopColor="#C4BFB1" />
            </linearGradient>
            <radialGradient id="zfOvenGlow" cx="0.5" cy="0.55" r="0.62">
              <stop offset="0%" stopColor="#FFD27D" />
              <stop offset="55%" stopColor="#E99A68" />
              <stop offset="100%" stopColor="#945634" />
            </radialGradient>

            {/* 炒锅渐变 */}
            <radialGradient id="zfWokRim" cx="0.38" cy="0.32" r="0.68">
              <stop offset="0%" stopColor="#6E7275" />
              <stop offset="65%" stopColor="#4A4E52" />
              <stop offset="100%" stopColor="#35383B" />
            </radialGradient>
            <radialGradient id="zfWokInner" cx="0.42" cy="0.38" r="0.62">
              <stop offset="0%" stopColor="#5D6164" />
              <stop offset="70%" stopColor="#43474A" />
              <stop offset="100%" stopColor="#303336" />
            </radialGradient>
            <linearGradient id="zfWokHandle" x1="176" y1="74" x2="226" y2="58" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C9A276" />
              <stop offset="100%" stopColor="#A67E53" />
            </linearGradient>

            {/* 汤锅渐变 */}
            <radialGradient id="zfPotBody" cx="0.35" cy="0.35" r="0.68">
              <stop offset="0%" stopColor="#B8CCA9" />
              <stop offset="65%" stopColor="#91A982" />
              <stop offset="100%" stopColor="#6E8760" />
            </radialGradient>
            <radialGradient id="zfPotInner" cx="0.5" cy="0.45" r="0.6">
              <stop offset="0%" stopColor="#FFF7E6" />
              <stop offset="100%" stopColor="#F4DFC1" />
            </radialGradient>
          </defs>

          {/* 柔和鼠尾草底色台面光斑 */}
          <ellipse cx="120" cy="136" rx="74" ry="13" fill="#91A982" fillOpacity={isCooking ? 0.24 : 0.14} />

          {/* 柔和星光装饰 */}
          <path
            d="M44 26L46 31L51 33L46 35L44 40L42 35L37 33L42 31L44 26Z"
            fill="#FBE178"
            opacity={isCooking ? 1 : 0.8}
          />
          <path
            d="M198 30L199.5 34L203.5 35.5L199.5 37L198 41L196.5 37L192.5 35.5L196.5 34L198 30Z"
            fill="#FBE178"
            opacity={isCooking ? 1 : 0.72}
          />

          {/* 上升热气 */}
          <g
            stroke="#91A982"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            opacity={isCooking ? 0.85 : droppedItems.length > 0 ? 0.42 : 0.18}
            className={isCooking ? 'animate-pulse' : ''}
          >
            <path d="M96 34 Q91 22 97 12" />
            <path d="M120 28 Q115 17 121 7" />
            <path d="M144 34 Q139 22 145 12" />
          </g>

          {cookware === '炒锅' && (
            <g>
              {/* 木质圆润锅柄 */}
              <path
                d="M174 79L222 61C226 59.5 230 62 229 66.5C228.5 68.5 226.8 70.2 224.8 71L177 89Z"
                fill="url(#zfWokHandle)"
              />
              <circle cx="218" cy="67" r="2.2" fill="#FAFAF6" />
              {/* 左侧圆润辅耳 */}
              <path
                d="M66 80C53 79 51 92 64 93"
                stroke="#4A4E52"
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
              />
              {/* 锅身圆肚 */}
              <path
                d="M61 78C65 118 88 134 120 134C152 134 175 118 179 78Z"
                fill="url(#zfWokRim)"
              />
              {/* 锅口内凹 */}
              <ellipse cx="120" cy="78" rx="59" ry="18" fill="url(#zfWokRim)" />
              <ellipse cx="120" cy="79" rx="51" ry="13.5" fill="url(#zfWokInner)" stroke="#707478" strokeWidth="1.2" />
              {/* 高光 */}
              <path
                d="M78 96C86 115 103 123 122 124"
                stroke="#FFFFFF"
                strokeOpacity="0.24"
                strokeWidth="3"
                strokeLinecap="round"
              />
              {/* 柔和灶火 */}
              <g
                fill={isCooking ? '#E99A68' : '#D9CFC2'}
                opacity={isCooking ? 0.95 : 0.45}
                className={isCooking ? 'animate-pulse' : ''}
              >
                <path d="M98 144 Q102 132 106 144 Z" />
                <path d="M114 145 Q120 129 126 145 Z" />
                <path d="M134 144 Q138 132 142 144 Z" />
              </g>
            </g>
          )}

          {cookware === '汤锅' && (
            <g>
              {/* 左右圆润双耳 */}
              <path
                d="M66 76C50 75 49 92 64 94"
                stroke="#7E976E"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M174 76C190 75 191 92 176 94"
                stroke="#7E976E"
                strokeWidth="7"
                strokeLinecap="round"
                fill="none"
              />
              {/* 鼠尾草绿圆润炖锅锅身 */}
              <path
                d="M62 70H178C179 102 172 132 120 132C68 132 61 102 62 70Z"
                fill="url(#zfPotBody)"
              />
              {/* 锅身高光 */}
              <path
                d="M76 84C75 100 80 116 90 122"
                stroke="#FFFFFF"
                strokeOpacity="0.38"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {/* 锅口与暖汤 */}
              <ellipse cx="120" cy="70" rx="58" ry="15" fill="#DCE6D5" stroke="#6E8760" strokeWidth="1.5" />
              <ellipse cx="120" cy="71" rx="49" ry="11" fill="url(#zfPotInner)" />
              {/* 锅盖斜放一角 */}
              <g transform="translate(152, 42) rotate(22)">
                <ellipse cx="14" cy="12" rx="18" ry="5" fill="#B8CCA9" stroke="#6E8760" strokeWidth="1.2" />
                <circle cx="14" cy="7" r="4" fill="#E99A68" />
              </g>
              {/* 柔和慢炖底火 */}
              <g
                stroke={isCooking ? '#E99A68' : '#C8D3C0'}
                strokeWidth="2.5"
                strokeLinecap="round"
                opacity={isCooking ? 0.95 : 0.55}
                className={isCooking ? 'animate-pulse' : ''}
              >
                <line x1="92" y1="142" x2="148" y2="142" />
                <line x1="104" y1="137" x2="136" y2="137" />
              </g>
            </g>
          )}

          {cookware === '烤箱' && (
            <g>
              {/* 底部防滑脚 */}
              <rect x="64" y="124" width="14" height="10" rx="5" fill="#42483F" />
              <rect x="132" y="124" width="14" height="10" rx="5" fill="#42483F" />
              <rect x="172" y="114" width="12" height="9" rx="4.5" fill="#5C6657" />

              {/* 右侧立体透视面 */}
              <path
                d="M154 46L190 34C194 33 198 36 198 41V108C198 113 195 117 190 119L156 132V46Z"
                fill="url(#zfOvenSide)"
              />
              {/* 顶部立体面 */}
              <path
                d="M46 52L94 32C99 30 104 30 109 31L192 35C196 36 195 39 190 41L156 54L46 52Z"
                fill="url(#zfOvenTop)"
              />
              {/* 正面圆润箱体 */}
              <rect x="44" y="48" width="114" height="82" rx="16" fill="url(#zfOvenFront)" />
              <rect x="46" y="50" width="110" height="78" rx="14" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.5" />

              {/* 顶部暖金旋钮 */}
              <ellipse cx="96" cy="40" rx="8" ry="4.5" fill="#CFA968" />
              <ellipse cx="96" cy="39" rx="6.5" ry="3.2" fill="#E8C684" />
              <ellipse cx="144" cy="37" rx="8" ry="4.5" fill="#CFA968" />
              <ellipse cx="144" cy="36" rx="6.5" ry="3.2" fill="#E8C684" />

              {/* 玻璃视窗 */}
              <rect x="58" y="66" width="76" height="52" rx="10" fill="#6F6B66" />
              <rect x="62" y="70" width="68" height="44" rx="7" fill="url(#zfOvenGlow)" />
              {/* 烤盘 */}
              <rect x="65" y="101" width="62" height="3.5" rx="1.7" fill="#B59373" />
              <path d="M68 75L76 105" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round" />

              {/* 暖金门把手 */}
              <rect x="68" y="55" width="54" height="6.5" rx="3.2" fill="#E99A68" />
              <rect x="70" y="56" width="50" height="2.4" rx="1.2" fill="#FAD7B4" />
              <rect x="141" y="76" width="6.5" height="30" rx="3.2" fill="#E99A68" />
            </g>
          )}
        </svg>

        {/* 落入锅中/烤盘上的软萌食材胶囊 */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 flex items-center justify-center flex-wrap gap-1 max-w-[168px] pointer-events-auto ${
            cookware === '烤箱'
              ? 'top-[56%] -translate-y-1/2 -ml-4'
              : cookware === '汤锅'
                ? 'top-[44%] -translate-y-1/2'
                : 'top-[47%] -translate-y-1/2'
          }`}
        >
          {droppedItems.length === 0 ? (
            <span className="text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full bg-white/90 text-[#8A9185] border border-dashed border-[#91A982]/55 shadow-xs">
              点选食材入锅
            </span>
          ) : (
            droppedItems.slice(0, 4).map((item) => (
              <div
                key={item.name}
                className="relative inline-flex items-center gap-1 pl-2.5 pr-1.5 py-0.5 text-[10.5px] font-semibold rounded-full bg-white/95 text-[#42483F] border border-[#91A982]/50 shadow-xs"
              >
                <button
                  type="button"
                  title={`移除 ${item.name}`}
                  aria-label={`移除锅中食材 ${item.name}`}
                  onClick={() => onRemoveItem?.(item.name)}
                  className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 rounded-full bg-[#D96B52] text-white flex items-center justify-center cursor-pointer transition-transform active:scale-90 shadow-xs"
                >
                  <X className="w-2.5 h-2.5" strokeWidth={2.8} />
                </button>
                <span className="leading-none">{item.emoji}</span>
                <span className="whitespace-nowrap">{item.name}</span>
              </div>
            ))
          )}
          {droppedItems.length > 4 && (
            <span className="zf-num text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#91A982] text-white shadow-xs">
              +{droppedItems.length - 4}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
