import React from 'react';
import { useApp } from '../context/AppContext';
import type { FoodArtKind } from '../types';

interface FoodArtProps {
  kind: FoodArtKind | string;
  className?: string;
  rounded?: string;
  showSteam?: boolean;
}

/**
 * 编辑风现代静物几何 / 低饱和器皿与食材意象插画色盘
 * 拒绝高饱和糖果配色，与 4 套矿石/陶土主题协调统一
 */
const EDITORIAL_PALETTES: Record<
  string,
  {
    paper: string;
    wash: string;
    vessel: string;
    ink: string;
    tone1: string;
    tone2: string;
    herb: string;
    code: string;
  }
> = {
  'tomato-egg': { paper: '#F4EFE7', wash: '#EAE0D2', vessel: '#FCF9F4', ink: '#2B241E', tone1: '#B85035', tone2: '#D1A04B', herb: '#4E6B52', code: 'NO.01' },
  'fried-tomato-egg': { paper: '#F3ECE4', wash: '#E8DBD0', vessel: '#FBF8F3', ink: '#2B221D', tone1: '#A94129', tone2: '#C78E3C', herb: '#4B6950', code: 'NO.02' },
  'steamed-fish': { paper: '#EDF2F0', wash: '#DFE8E5', vessel: '#FAFCFB', ink: '#1D2926', tone1: '#6D858B', tone2: '#9CB0B4', herb: '#38685B', code: 'NO.03' },
  'chicken-grain-bowl': { paper: '#EFF1EB', wash: '#E2E6DC', vessel: '#FBFBF8', ink: '#22261F', tone1: '#9C683D', tone2: '#C29B6B', herb: '#476A4E', code: 'NO.04' },
  'oat-egg-plate': { paper: '#F4F0E8', wash: '#E9E1D3', vessel: '#FCFBF7', ink: '#29241D', tone1: '#BFA075', tone2: '#C99848', herb: '#577355', code: 'NO.05' },
  'chestnut-chicken': { paper: '#F2ECE5', wash: '#E6DACD', vessel: '#FAF7F2', ink: '#2A211B', tone1: '#7E4627', tone2: '#AD7144', herb: '#4A684D', code: 'NO.06' },
  'fermented-rice-balls': { paper: '#F4EFEA', wash: '#E9DFD6', vessel: '#FDFBF8', ink: '#2A231E', tone1: '#EDE7DE', tone2: '#C79647', herb: '#A24B42', code: 'NO.07' },
  'tomato-beef-soup': { paper: '#F3ECE6', wash: '#E7DAD1', vessel: '#FCF8F4', ink: '#2A201C', tone1: '#A64631', tone2: '#6C3D2A', herb: '#4A6B52', code: 'NO.08' },
  'baby-steamed-egg': { paper: '#F5F1E7', wash: '#EAE2CE', vessel: '#FDFBF6', ink: '#2B261C', tone1: '#D8B767', tone2: '#BE9442', herb: '#527053', code: 'NO.09' },
  'garlic-broccoli': { paper: '#ECF2EE', wash: '#DDE8E1', vessel: '#FAFCFB', ink: '#1C2822', tone1: '#3D6E55', tone2: '#6A947B', herb: '#C5B063', code: 'NO.10' },
  'hot-sour-potato': { paper: '#F4EFE6', wash: '#E9E0CE', vessel: '#FCF9F3', ink: '#2A241B', tone1: '#C5A04A', tone2: '#A34330', herb: '#4C6D50', code: 'NO.11' },
  'mango-pomelo-sago': { paper: '#F5F0E4', wash: '#EBE1CA', vessel: '#FDFBF6', ink: '#2C251A', tone1: '#CE953C', tone2: '#B96B62', herb: '#4D735D', code: 'NO.12' },
  'osmanthus-latte': { paper: '#F2EDE7', wash: '#E6DDD3', vessel: '#FCF9F5', ink: '#28211B', tone1: '#7A5134', tone2: '#C8A373', herb: '#B8893D', code: 'NO.13' },
  'caramel-pudding': { paper: '#F4EEE6', wash: '#E8DDD0', vessel: '#FCF9F4', ink: '#2B221B', tone1: '#D5B06A', tone2: '#824122', herb: '#A84A38', code: 'NO.14' },
  'pumpkin-soup': { paper: '#F5EFE7', wash: '#E9DDD0', vessel: '#FCF9F4', ink: '#2B221B', tone1: '#BA6D34', tone2: '#D59C68', herb: '#466951', code: 'NO.15' },
  'avocado-toast': { paper: '#EEF2EC', wash: '#DFE7DC', vessel: '#FAFCF9', ink: '#1E271E', tone1: '#68865D', tone2: '#9E734E', herb: '#BEA051', code: 'NO.16' },
  'shrimp-salad': { paper: '#EDF2F0', wash: '#DFE8E4', vessel: '#FAFCFB', ink: '#1C2724', tone1: '#C2644B', tone2: '#638564', herb: '#BF9A4B', code: 'NO.17' },
  'warm-noodle': { paper: '#F3EEE7', wash: '#E7DDD0', vessel: '#FCF9F4', ink: '#2A231C', tone1: '#C1904C', tone2: '#A64D35', herb: '#4B6A51', code: 'NO.18' },
};

export const FoodArt: React.FC<FoodArtProps> = ({
  kind,
  className = 'w-full h-36',
  rounded,
  showSteam = false,
}) => {
  const { currentTheme } = useApp();
  const isDark = Boolean(currentTheme.isDark);
  const basePal = EDITORIAL_PALETTES[kind] ?? EDITORIAL_PALETTES['tomato-egg'];
  const pal = isDark
    ? {
        ...basePal,
        paper: 'var(--art-bg-1, #1A263D)',
        wash: 'var(--art-bg-2, #233250)',
        vessel: '#1C2A44',
        ink: '#D5E0EE',
      }
    : basePal;

  const renderStillLife = () => {
    switch (kind) {
      case 'mango-pomelo-sago':
      case 'osmanthus-latte':
        return (
          <g>
            {/* 建筑感背景构图色块 */}
            <rect x="26" y="22" width="56" height="98" fill={pal.wash} />
            <line x1="26" y1="120" x2="174" y2="120" stroke={pal.ink} strokeWidth="1" strokeOpacity="0.24" />
            {/* 利落直身玻璃杯 */}
            <path
              d="M78 36 L82 114 L118 114 L122 36 Z"
              fill={pal.vessel}
              stroke={pal.ink}
              strokeWidth="1.35"
              strokeLinejoin="miter"
            />
            {/* 底部分层色带 */}
            <path d="M81 78 L82.6 112.5 L117.4 112.5 L119 78 Z" fill={pal.tone2} fillOpacity="0.72" />
            <path d="M79.3 52 L80.8 78 L119.2 78 L120.7 52 Z" fill={pal.tone1} fillOpacity="0.86" />
            {/* 几何冰块线框 */}
            <rect x="88" y="57" width="11" height="10" fill="none" stroke={pal.vessel} strokeWidth="1.2" opacity="0.85" />
            <rect x="103" y="62" width="10" height="9" fill="none" stroke={pal.vessel} strokeWidth="1.2" opacity="0.75" />
            {/* 极简金属细吸管 */}
            <line x1="112" y1="20" x2="102" y2="70" stroke={pal.ink} strokeWidth="1.6" />
            {/* 细线桂花/果粒几何点缀 */}
            <circle cx="94" cy="46" r="3" fill={pal.herb} />
            <circle cx="106" cy="47" r="2.2" fill={pal.tone2} />
            <circle cx="144" cy="54" r="14" fill="none" stroke={pal.ink} strokeWidth="0.9" strokeOpacity="0.22" />
          </g>
        );

      case 'caramel-pudding':
        return (
          <g>
            <circle cx="148" cy="44" r="22" fill={pal.wash} />
            <line x1="28" y1="112" x2="172" y2="112" stroke={pal.ink} strokeWidth="1" strokeOpacity="0.24" />
            {/* 高脚瓷碟 */}
            <path d="M52 103 L148 103 L138 111 L62 111 Z" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.3" />
            {/* 几何梯形布丁体 */}
            <path d="M72 103 L81 56 L119 56 L128 103 Z" fill={pal.tone1} stroke={pal.ink} strokeWidth="1.3" />
            {/* 焦糖顶层 */}
            <path d="M81 56 L119 56 L121 67 L79 67 Z" fill={pal.tone2} />
            <path d="M79 67 Q88 73 95 67 Q103 74 111 67 Q117 71 121 67" fill="none" stroke={pal.tone2} strokeWidth="2.4" />
            {/* 精致长柄金属勺 */}
            <line x1="138" y1="98" x2="164" y2="72" stroke={pal.ink} strokeWidth="1.3" />
            <ellipse cx="136" cy="100" rx="6" ry="3.2" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.2" transform="rotate(-35 136 100)" />
            <circle cx="100" cy="48" r="4" fill={pal.herb} />
          </g>
        );

      case 'steamed-fish':
        return (
          <g>
            <rect x="24" y="30" width="152" height="84" fill={pal.wash} fillOpacity="0.55" />
            {/* 长椭圆手工瓷盘 */}
            <ellipse cx="100" cy="76" rx="62" ry="29" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.3" />
            <ellipse cx="100" cy="76" rx="52" ry="22" fill="none" stroke={pal.ink} strokeWidth="0.75" strokeOpacity="0.22" />
            {/* 现代单线鱼形静物 */}
            <path
              d="M54 76 Q86 54 128 69 L144 61 L139 76 L144 91 L128 83 Q86 98 54 76 Z"
              fill={pal.tone2}
              fillOpacity="0.35"
              stroke={pal.ink}
              strokeWidth="1.4"
              strokeLinejoin="miter"
            />
            <line x1="80" y1="68" x2="86" y2="83" stroke={pal.ink} strokeWidth="1.1" />
            <line x1="94" y1="67" x2="100" y2="83" stroke={pal.ink} strokeWidth="1.1" />
            <line x1="108" y1="69" x2="113" y2="82" stroke={pal.ink} strokeWidth="1.1" />
            {/* 细线葱丝与点缀 */}
            <path d="M74 74 Q94 66 116 74" fill="none" stroke={pal.herb} strokeWidth="1.8" />
            <path d="M80 79 Q98 72 118 79" fill="none" stroke={pal.herb} strokeWidth="1.3" />
            <circle cx="67" cy="74" r="1.8" fill={pal.ink} />
          </g>
        );

      case 'pumpkin-soup':
      case 'fermented-rice-balls':
      case 'baby-steamed-egg':
      case 'tomato-beef-soup':
        return (
          <g>
            {/* 建筑几何托底 */}
            <rect x="118" y="24" width="54" height="92" fill={pal.wash} />
            <line x1="26" y1="116" x2="174" y2="116" stroke={pal.ink} strokeWidth="1" strokeOpacity="0.24" />
            {/* 极简粗陶直壁汤碗 */}
            <path
              d="M54 64 L59 104 Q100 112 141 104 L146 64 Z"
              fill={pal.vessel}
              stroke={pal.ink}
              strokeWidth="1.35"
            />
            <ellipse cx="100" cy="64" rx="46" ry="13" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.35" />
            <ellipse cx="100" cy="64" rx="39" ry="9.5" fill={pal.tone1} />
            {kind === 'fermented-rice-balls' ? (
              <g>
                <circle cx="86" cy="64" r="5.2" fill={pal.vessel} stroke={pal.ink} strokeWidth="1" />
                <circle cx="100" cy="66" r="5.5" fill={pal.vessel} stroke={pal.ink} strokeWidth="1" />
                <circle cx="114" cy="63" r="5" fill={pal.vessel} stroke={pal.ink} strokeWidth="1" />
                <circle cx="94" cy="59" r="2" fill={pal.tone2} />
                <circle cx="108" cy="60" r="2" fill={pal.herb} />
              </g>
            ) : kind === 'tomato-beef-soup' ? (
              <g>
                <rect x="80" y="60" width="12" height="7.5" fill={pal.tone2} />
                <rect x="103" y="59" width="13" height="8" fill={pal.tone2} />
                <circle cx="97" cy="66" r="3.5" fill={pal.herb} />
              </g>
            ) : (
              <g>
                <path d="M82 64 Q100 58 118 64" fill="none" stroke={pal.vessel} strokeWidth="1.6" />
                <circle cx="100" cy="63.5" r="2.6" fill={pal.herb} />
              </g>
            )}
            {/* 细线餐垫边框 */}
            <rect x="44" y="109" width="112" height="3" fill={pal.ink} fillOpacity="0.12" />
          </g>
        );

      default:
        return (
          <g>
            {/* 杂志静物构图色块 */}
            <rect x="24" y="22" width="76" height="98" fill={pal.wash} fillOpacity="0.72" />
            <circle cx="154" cy="40" r="16" fill="none" stroke={pal.ink} strokeWidth="0.85" strokeOpacity="0.2" />
            {/* 手工陶盘双同心线 */}
            <circle cx="100" cy="76" r="44" fill={pal.vessel} stroke={pal.ink} strokeWidth="1.35" />
            <circle cx="100" cy="76" r="35" fill="none" stroke={pal.ink} strokeWidth="0.75" strokeOpacity="0.22" />
            {/* 克制几何食材层次 */}
            <circle cx="90" cy="71" r="14" fill={pal.tone1} fillOpacity="0.88" />
            <circle cx="110" cy="75" r="13" fill={pal.tone2} fillOpacity="0.88" />
            <path d="M84 85 Q100 97 116 83" fill="none" stroke={pal.ink} strokeWidth="1.2" strokeOpacity="0.45" />
            <circle cx="99" cy="85" r="9.5" fill={pal.tone1} fillOpacity="0.72" />
            {/* 极简香草叶 */}
            <path d="M97 65 Q104 56 111 63 Q104 69 97 65 Z" fill={pal.herb} />
            <circle cx="84" cy="82" r="2.8" fill={pal.herb} />
            {/* 右侧平行筷子线描 */}
            <line x1="156" y1="42" x2="152" y2="114" stroke={pal.ink} strokeWidth="1.2" strokeOpacity="0.55" />
            <line x1="163" y1="42" x2="159" y2="114" stroke={pal.ink} strokeWidth="1.2" strokeOpacity="0.55" />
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
      <svg
        viewBox="0 0 200 144"
        className="w-full h-full block"
        style={isDark ? { filter: 'brightness(1.14) saturate(1.08)' } : undefined}
        aria-hidden="true"
      >
        {/* 细网格参考线 */}
        <line x1="16" y1="16" x2="184" y2="16" stroke={pal.ink} strokeWidth="0.6" strokeOpacity="0.14" />
        <line x1="16" y1="128" x2="184" y2="128" stroke={pal.ink} strokeWidth="0.6" strokeOpacity="0.14" />
        {/* 极简期刊编号角标 */}
        <text
          x="180"
          y="26"
          textAnchor="end"
          fontSize="7"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
          letterSpacing="1.2"
          fill={pal.ink}
          fillOpacity="0.38"
        >
          {pal.code}
        </text>
        {showSteam && (
          <g stroke={pal.ink} strokeOpacity="0.3" strokeWidth="1.15" fill="none">
            <path d="M88 38 Q86 31 89 24" />
            <path d="M100 34 Q98 27 101 20" />
            <path d="M112 38 Q110 31 113 24" />
          </g>
        )}
        {renderStillLife()}
      </svg>
    </div>
  );
};

interface ChefMascotProps {
  mood?: 'happy' | 'thinking' | 'cheer' | 'waving';
  size?: number;
  className?: string;
}

/**
 * 极简几何单线厨师帽/器皿徽标（去卡通化，高级克制视觉）
 */
export const ChefMascot: React.FC<ChefMascotProps> = ({
  mood = 'happy',
  size = 40,
  className = '',
}) => {
  const { uiStyleId } = useApp();
  const frameRadius = uiStyleId === 'modern' ? 12 : uiStyleId === 'swiss' ? 1 : 4;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={`shrink-0 ${className}`}
      aria-label="小厨徽标"
    >
      {/* 外框 */}
      <rect
        x="3"
        y="3"
        width="42"
        height="42"
        rx={frameRadius}
        fill="var(--bg-soft)"
        stroke="var(--border-strong)"
        strokeWidth="1.4"
      />
      {/* 极简几何厨师帽单线造型 */}
      <path
        d="M15 26 V22.5 C12.2 21.8 11.5 17.8 14.4 16.2 C15.2 12.2 19.6 10.6 24 12.4 C28.4 10.6 32.8 12.2 33.6 16.2 C36.5 17.8 35.8 21.8 33 22.5 V26 Z"
        fill="var(--bg-card)"
        stroke="var(--text-primary)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* 帽檐结构线 */}
      <line x1="15" y1="26" x2="33" y2="26" stroke="var(--text-primary)" strokeWidth="1.6" />
      <rect x="15" y="26" width="18" height="4.5" fill="var(--brand)" />
      {/* 下方极简器皿碗弧线 */}
      <path
        d="M14 34 H34 C33.2 37.8 29.2 40 24 40 C18.8 40 14.8 37.8 14 34 Z"
        fill="none"
        stroke="var(--text-primary)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* 细腻状态指示点 */}
      {mood === 'thinking' ? (
        <g fill="var(--brand)">
          <circle cx="20" cy="19" r="1.1" />
          <circle cx="24" cy="19" r="1.1" />
          <circle cx="28" cy="19" r="1.1" />
        </g>
      ) : (
        <line
          x1="21"
          y1="19"
          x2="27"
          y2="19"
          stroke="var(--brand)"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
      )}
    </svg>
  );
};
