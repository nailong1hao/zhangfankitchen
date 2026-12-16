import React from 'react';
import type { FoodArtKind } from '../types';

interface FoodArtProps {
  kind: FoodArtKind | string;
  className?: string;
  rounded?: string;
  showSteam?: boolean;
}

/**
 * 掌饭小厨 · 奶油鼠尾草暖色料理静物插画色盘
 * 与 #FAFAF6 奶油底、#E8EFE3 柔绿、#E99A68 暖杏及真实摄影图自然衔接。
 */
const CHEF_PALETTES: Record<
  string,
  {
    paper: string;
    wash: string;
    vessel: string;
    ink: string;
    tone1: string;
    tone2: string;
    herb: string;
  }
> = {
  'tomato-egg': { paper: '#FAF5EC', wash: '#F1E4D1', vessel: '#FFFFFF', ink: '#42483F', tone1: '#DF6D51', tone2: '#F0BD5E', herb: '#7A9A69' },
  'fried-tomato-egg': { paper: '#F9F2EA', wash: '#EEDCC9', vessel: '#FFFFFF', ink: '#42483F', tone1: '#D55E43', tone2: '#E7B052', herb: '#6E8E5F' },
  'steamed-fish': { paper: '#EFF5EE', wash: '#E0EBDD', vessel: '#FFFFFF', ink: '#42483F', tone1: '#8CA39A', tone2: '#B4C7BE', herb: '#6E8760' },
  'chicken-grain-bowl': { paper: '#F2F5ED', wash: '#E5ECE0', vessel: '#FFFFFF', ink: '#42483F', tone1: '#D8925C', tone2: '#E5BE8A', herb: '#7E9D6D' },
  'oat-egg-plate': { paper: '#FAF6EE', wash: '#EFE6D5', vessel: '#FFFFFF', ink: '#42483F', tone1: '#D6B688', tone2: '#EBB95E', herb: '#84A073' },
  'chestnut-chicken': { paper: '#F8F1E8', wash: '#EDE0CF', vessel: '#FFFFFF', ink: '#42483F', tone1: '#A76A43', tone2: '#D89B67', herb: '#739163' },
  'fermented-rice-balls': { paper: '#FAF4EE', wash: '#F1E5DA', vessel: '#FFFFFF', ink: '#42483F', tone1: '#F4EDE4', tone2: '#E3B063', herb: '#D97B66' },
  'tomato-beef-soup': { paper: '#FAF2EC', wash: '#F0DFD3', vessel: '#FFFFFF', ink: '#42483F', tone1: '#D4684C', tone2: '#8B5940', herb: '#739464' },
  'baby-steamed-egg': { paper: '#FBF7EC', wash: '#F2E9CF', vessel: '#FFFFFF', ink: '#42483F', tone1: '#ECCD78', tone2: '#D9AD54', herb: '#84A173' },
  'garlic-broccoli': { paper: '#EEF4EC', wash: '#E0ECDC', vessel: '#FFFFFF', ink: '#42483F', tone1: '#6F9968', tone2: '#95B78A', herb: '#D8BE6B' },
  'hot-sour-potato': { paper: '#FAF5EB', wash: '#EFE5CE', vessel: '#FFFFFF', ink: '#42483F', tone1: '#E2BC64', tone2: '#D6694E', herb: '#769567' },
  'mango-pomelo-sago': { paper: '#FBF6E9', wash: '#F3E7CB', vessel: '#FFFFFF', ink: '#42483F', tone1: '#EAB24E', tone2: '#E28674', herb: '#7A9C6D' },
  'osmanthus-latte': { paper: '#F8F2EA', wash: '#ECE1D3', vessel: '#FFFFFF', ink: '#42483F', tone1: '#A57551', tone2: '#DFBA88', herb: '#DFAD52' },
  'caramel-pudding': { paper: '#FAF3EA', wash: '#EFE1D0', vessel: '#FFFFFF', ink: '#42483F', tone1: '#E8C680', tone2: '#B46437', herb: '#D9725B' },
  'pumpkin-soup': { paper: '#FBF4EB', wash: '#F2E2D0', vessel: '#FFFFFF', ink: '#42483F', tone1: '#E28F51', tone2: '#F0BA82', herb: '#759467' },
  'avocado-toast': { paper: '#EFF4EC', wash: '#E1ECDC', vessel: '#FFFFFF', ink: '#42483F', tone1: '#86A774', tone2: '#C79B6E', herb: '#DEC16B' },
  'shrimp-salad': { paper: '#F0F5EE', wash: '#E2ECE0', vessel: '#FFFFFF', ink: '#42483F', tone1: '#E48165', tone2: '#89A978', herb: '#DFBC64' },
  'warm-noodle': { paper: '#F9F3EA', wash: '#EEE2D2', vessel: '#FFFFFF', ink: '#42483F', tone1: '#DFAC64', tone2: '#D46E4E', herb: '#779568' },
};

export const FoodArt: React.FC<FoodArtProps> = ({
  kind,
  className = 'w-full h-36',
  rounded,
  showSteam = false,
}) => {
  const pal = CHEF_PALETTES[kind] ?? CHEF_PALETTES['tomato-egg'];

  const renderStillLife = () => {
    switch (kind) {
      case 'mango-pomelo-sago':
      case 'osmanthus-latte':
        return (
          <g>
            <circle cx="54" cy="46" r="30" fill={pal.wash} fillOpacity="0.8" />
            <ellipse cx="100" cy="118" rx="44" ry="8" fill={pal.wash} />
            <path
              d="M78 38 L83 114 Q100 118 117 114 L122 38 Z"
              fill={pal.vessel}
              stroke={pal.ink}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M82 78 L84 112 Q100 115 116 112 L118 78 Z" fill={pal.tone2} fillOpacity="0.72" />
            <path d="M80 54 L81.8 78 L118.2 78 L120 54 Z" fill={pal.tone1} fillOpacity="0.86" />
            <rect x="88" y="59" width="10" height="9" rx="2.5" fill="none" stroke={pal.vessel} strokeWidth="1.3" opacity="0.88" />
            <rect x="103" y="63" width="9" height="8" rx="2.5" fill="none" stroke={pal.vessel} strokeWidth="1.3" opacity="0.78" />
            <line x1="112" y1="22" x2="103" y2="68" stroke={pal.ink} strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="94" cy="48" r="3.2" fill={pal.herb} />
            <circle cx="106" cy="49" r="2.4" fill={pal.tone2} />
          </g>
        );

      case 'caramel-pudding':
        return (
          <g>
            <circle cx="144" cy="44" r="24" fill={pal.wash} fillOpacity="0.85" />
            <ellipse cx="100" cy="111" rx="54" ry="9" fill={pal.wash} />
            <path
              d="M54 103 L146 103 Q138 112 100 112 Q62 112 54 103 Z"
              fill={pal.vessel}
              stroke={pal.ink}
              strokeWidth="1.4"
            />
            <path
              d="M72 103 L81 58 Q100 54 119 58 L128 103 Z"
              fill={pal.tone1}
              stroke={pal.ink}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M81 58 Q100 54 119 58 L121 68 L79 68 Z" fill={pal.tone2} />
            <path
              d="M79 68 Q88 74 95 68 Q103 75 111 68 Q117 72 121 68"
              fill="none"
              stroke={pal.tone2}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <circle cx="100" cy="49" r="4.5" fill={pal.herb} />
          </g>
        );

      case 'steamed-fish':
        return (
          <g>
            <ellipse cx="100" cy="80" rx="68" ry="34" fill={pal.wash} fillOpacity="0.7" />
            <ellipse cx="100" cy="76" rx="60" ry="28" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.4" />
            <ellipse cx="100" cy="76" rx="50" ry="21" fill="none" stroke={pal.ink} strokeWidth="0.8" strokeOpacity="0.18" />
            <path
              d="M55 76 Q86 55 127 69 L142 62 L138 76 L142 90 L127 83 Q86 97 55 76 Z"
              fill={pal.tone2}
              fillOpacity="0.45"
              stroke={pal.ink}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M74 74 Q94 66 116 74" fill="none" stroke={pal.herb} strokeWidth="2" strokeLinecap="round" />
            <path d="M80 79 Q98 72 118 79" fill="none" stroke={pal.herb} strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="68" cy="74" r="1.9" fill={pal.ink} />
          </g>
        );

      case 'pumpkin-soup':
      case 'fermented-rice-balls':
      case 'baby-steamed-egg':
      case 'tomato-beef-soup':
        return (
          <g>
            <circle cx="144" cy="44" r="28" fill={pal.wash} fillOpacity="0.8" />
            <ellipse cx="100" cy="112" rx="48" ry="8" fill={pal.wash} />
            <path
              d="M54 64 L59 102 Q100 112 141 102 L146 64 Z"
              fill={pal.vessel}
              stroke={pal.ink}
              strokeWidth="1.45"
              strokeLinejoin="round"
            />
            <ellipse cx="100" cy="64" rx="46" ry="13" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.45" />
            <ellipse cx="100" cy="64" rx="39" ry="9.5" fill={pal.tone1} />
            {kind === 'fermented-rice-balls' ? (
              <g>
                <circle cx="86" cy="64" r="5.2" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.1" />
                <circle cx="100" cy="66" r="5.5" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.1" />
                <circle cx="114" cy="63" r="5" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.1" />
                <circle cx="94" cy="59" r="2.2" fill={pal.tone2} />
                <circle cx="108" cy="60" r="2.2" fill={pal.herb} />
              </g>
            ) : kind === 'tomato-beef-soup' ? (
              <g>
                <rect x="80" y="60" width="12" height="7.5" rx="3" fill={pal.tone2} />
                <rect x="103" y="59" width="13" height="8" rx="3" fill={pal.tone2} />
                <circle cx="97" cy="66" r="3.6" fill={pal.herb} />
              </g>
            ) : (
              <g>
                <path d="M82 64 Q100 58 118 64" fill="none" stroke={pal.vessel} strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="100" cy="63.5" r="2.8" fill={pal.herb} />
              </g>
            )}
          </g>
        );

      default:
        return (
          <g>
            <circle cx="62" cy="54" r="36" fill={pal.wash} fillOpacity="0.8" />
            <circle cx="152" cy="40" r="16" fill={pal.wash} fillOpacity="0.55" />
            <circle cx="100" cy="76" r="44" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.4" />
            <circle cx="100" cy="76" r="35" fill="none" stroke={pal.ink} strokeWidth="0.8" strokeOpacity="0.16" />
            <circle cx="90" cy="71" r="14" fill={pal.tone1} fillOpacity="0.9" />
            <circle cx="110" cy="75" r="13" fill={pal.tone2} fillOpacity="0.9" />
            <path d="M84 85 Q100 96 116 83" fill="none" stroke={pal.ink} strokeWidth="1.3" strokeOpacity="0.4" strokeLinecap="round" />
            <circle cx="99" cy="85" r="9.5" fill={pal.tone1} fillOpacity="0.75" />
            <path d="M97 65 Q104 56 111 63 Q104 69 97 65 Z" fill={pal.herb} />
            <circle cx="84" cy="82" r="2.8" fill={pal.herb} />
            <line x1="156" y1="42" x2="152" y2="112" stroke={pal.ink} strokeWidth="1.4" strokeOpacity="0.5" strokeLinecap="round" />
            <line x1="163" y1="42" x2="159" y2="112" stroke={pal.ink} strokeWidth="1.4" strokeOpacity="0.5" strokeLinecap="round" />
          </g>
        );
    }
  };

  return (
    <div
      className={`relative overflow-hidden select-none ${rounded ?? ''} ${className}`}
      style={{
        backgroundColor: pal.paper,
        borderRadius: rounded ? undefined : 'var(--r-media)',
      }}
    >
      <svg viewBox="0 0 200 144" className="w-full h-full block" aria-hidden="true">
        {showSteam && (
          <g stroke={pal.ink} strokeOpacity="0.28" strokeWidth="1.4" strokeLinecap="round" fill="none">
            <path d="M88 38 Q85 31 89 24" />
            <path d="M100 34 Q97 27 101 20" />
            <path d="M112 38 Q109 31 113 24" />
          </g>
        )}
        {renderStillLife()}
      </svg>
    </div>
  );
};

export interface ChefMascotProps {
  mood?: 'happy' | 'thinking' | 'cheer' | 'waving';
  size?: number;
  variant?: 'hat' | 'character';
  className?: string;
}

const CHEF_HAT_IMG = '/assets/chef/chef_hat_13dc4ac8.png';
const CHEF_CHAR_IMG = '/assets/chef/chef_character_9a666fed.png';

/**
 * 掌饭小厨统一形象组件（与 zhangfan-chef 小厨素材保持一致）
 */
export const ChefMascot: React.FC<ChefMascotProps> = ({
  mood = 'happy',
  size = 40,
  variant,
  className = '',
}) => {
  const useCharacter =
    variant === 'character' || (!variant && (mood === 'cheer' || mood === 'waving'));
  const imgSrc = useCharacter ? CHEF_CHAR_IMG : CHEF_HAT_IMG;

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center rounded-2xl bg-[#E8EFE3] border border-[#91A982]/25 p-1 shrink-0 overflow-hidden ${className}`}
      aria-label="掌饭小厨形象"
    >
      <img
        src={imgSrc}
        alt="掌饭小厨"
        draggable={false}
        className="w-full h-full object-contain select-none pointer-events-none"
      />
      {mood === 'thinking' && (
        <span className="absolute bottom-0.5 right-0.5 flex items-center gap-[2px] px-1 py-0.5 rounded-full bg-white/95 shadow-2xs">
          <span className="w-1 h-1 rounded-full bg-[#91A982] animate-bounce" />
          <span className="w-1 h-1 rounded-full bg-[#91A982] animate-bounce [animation-delay:0.15s]" />
          <span className="w-1 h-1 rounded-full bg-[#91A982] animate-bounce [animation-delay:0.3s]" />
        </span>
      )}
    </span>
  );
};
