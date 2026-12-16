import React from 'react';

export type CanonicalMoodId = 'happy' | 'down' | 'irritable' | 'tired' | 'calm' | 'excited';

export type SupportedMoodId =
  | CanonicalMoodId
  | 'sad'
  | 'anxious'
  | 'relaxed'
  | (string & {});

export interface MoodVisualMeta {
  id: CanonicalMoodId;
  label: string;
  circleBg: string;
  activeRing: string;
}

export const MOOD_VISUAL_META: Record<CanonicalMoodId, MoodVisualMeta> = {
  happy: {
    id: 'happy',
    label: '开心',
    circleBg: '#F6E3BA',
    activeRing: '#E99A68',
  },
  down: {
    id: 'down',
    label: '低落',
    circleBg: '#DCE6EE',
    activeRing: '#88A6C2',
  },
  irritable: {
    id: 'irritable',
    label: '烦躁',
    circleBg: '#F3D8CC',
    activeRing: '#E99A68',
  },
  tired: {
    id: 'tired',
    label: '疲惫',
    circleBg: '#E3DFEB',
    activeRing: '#9E93B8',
  },
  calm: {
    id: 'calm',
    label: '平静',
    circleBg: '#D4E4D1',
    activeRing: '#91A982',
  },
  excited: {
    id: 'excited',
    label: '超开心',
    circleBg: '#FBE2C6',
    activeRing: '#E99A68',
  },
};

export function normalizeMoodId(mood?: string | null): CanonicalMoodId {
  if (!mood) return 'happy';
  const key = mood.trim().toLowerCase();
  if (key === 'happy' || key.includes('开心') || key.includes('喜悦') || key.includes('愉悦')) {
    if (key.includes('超开心') || key.includes('兴奋')) return 'excited';
    return 'happy';
  }
  if (key === 'excited' || key.includes('兴奋') || key.includes('元气') || key.includes('满足')) {
    return 'excited';
  }
  if (key === 'down' || key === 'sad' || key.includes('低落') || key.includes('难过') || key.includes('郁闷')) {
    return 'down';
  }
  if (
    key === 'irritable' ||
    key === 'anxious' ||
    key.includes('烦躁') ||
    key.includes('焦虑') ||
    key.includes('解压')
  ) {
    return 'irritable';
  }
  if (key === 'tired' || key.includes('疲惫') || key.includes('累') || key.includes('困')) {
    return 'tired';
  }
  if (
    key === 'calm' ||
    key === 'relaxed' ||
    key.includes('平静') ||
    key.includes('放松') ||
    key.includes('惬意')
  ) {
    return 'calm';
  }
  return 'happy';
}

export function getMoodVisualMeta(mood?: string | null): MoodVisualMeta {
  return MOOD_VISUAL_META[normalizeMoodId(mood)];
}

export interface MoodFaceIconProps {
  mood: SupportedMoodId;
  className?: string;
}

/**
 * 掌饭小厨手绘感奶油风心情表情 SVG 图标
 * 同时兼容 zhangfan-chef（happy/down/irritable/tired/calm）与 zhangfan-app（happy/sad/anxious/tired/calm/excited）及中文心情标签。
 */
export const MoodFaceIcon: React.FC<MoodFaceIconProps> = ({
  mood,
  className = 'w-6 h-6',
}) => {
  const canonical = normalizeMoodId(mood);

  switch (canonical) {
    case 'happy':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <circle cx="9.5" cy="11.5" r="1.4" fill="#42483F" />
          <circle cx="18.5" cy="11.5" r="1.4" fill="#42483F" />
          <path
            d="M9.5 16C10.5 18.2 12.2 19.2 14 19.2C15.8 19.2 17.5 18.2 18.5 16"
            stroke="#42483F"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'excited':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M8 12.5C8.8 10.6 10.6 10.6 11.4 12.5"
            stroke="#42483F"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
          <path
            d="M16.6 12.5C17.4 10.6 19.2 10.6 20 12.5"
            stroke="#42483F"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
          <circle cx="7.4" cy="15.2" r="1.3" fill="#E99A68" fillOpacity="0.55" />
          <circle cx="20.6" cy="15.2" r="1.3" fill="#E99A68" fillOpacity="0.55" />
          <path
            d="M9.6 15.8C10.6 18.4 12.2 19.6 14 19.6C15.8 19.6 17.4 18.4 18.4 15.8"
            stroke="#42483F"
            strokeWidth="1.95"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'down':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path d="M8.5 11.5L10.8 10.5" stroke="#42483F" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M19.5 11.5L17.2 10.5" stroke="#42483F" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="9.8" cy="12.6" r="1.1" fill="#42483F" />
          <circle cx="18.2" cy="12.6" r="1.1" fill="#42483F" />
          <path
            d="M10.5 18.2C11.6 16.7 12.8 16.2 14 16.2C15.2 16.2 16.4 16.7 17.5 18.2"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M18.8 15.1C18.8 15.1 19.8 16.5 19.8 17.2C19.8 17.8 19.3 18.2 18.8 18.2C18.3 18.2 17.8 17.8 17.8 17.2C17.8 16.5 18.8 15.1 18.8 15.1Z"
            fill="#6C91B4"
          />
        </svg>
      );
    case 'irritable':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path d="M8.5 10.5L11.5 12.2" stroke="#42483F" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M19.5 10.5L16.5 12.2" stroke="#42483F" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="9.8" cy="13.2" r="1.1" fill="#42483F" />
          <circle cx="18.2" cy="13.2" r="1.1" fill="#42483F" />
          <path
            d="M10.5 18.4C11.7 16.9 12.8 16.4 14 16.4C15.2 16.4 16.3 16.9 17.5 18.4"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'tired':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.2 12.2C9.2 13.1 10.5 13.1 11.5 12.2"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M16.5 12.2C17.5 13.1 18.8 13.1 19.8 12.2"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M11.8 17.5H16.2" stroke="#42483F" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'calm':
      return (
        <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
          <path
            d="M8.2 12.4C9.1 13.5 10.5 13.5 11.4 12.4"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M16.6 12.4C17.5 13.5 18.9 13.5 19.8 12.4"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M11 16.8C12 18 13 18.4 14 18.4C15 18.4 16 18 17 16.8"
            stroke="#42483F"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
  }
};

export interface MoodBadgeProps {
  mood: SupportedMoodId;
  label?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  showLabel?: boolean;
  className?: string;
}

const BADGE_SIZE_MAP = {
  xs: { circle: 'w-6 h-6', icon: 'w-4 h-4', text: 'text-[10.5px]' },
  sm: { circle: 'w-8 h-8', icon: 'w-5 h-5', text: 'text-[11px]' },
  md: { circle: 'w-11 h-11', icon: 'w-6 h-6', text: 'text-[12px]' },
  lg: { circle: 'w-12 h-12', icon: 'w-7 h-7', text: 'text-[12.5px]' },
} as const;

export const MoodBadge: React.FC<MoodBadgeProps> = ({
  mood,
  label,
  size = 'sm',
  selected = false,
  showLabel = false,
  className = '',
}) => {
  const meta = getMoodVisualMeta(mood);
  const s = BADGE_SIZE_MAP[size];

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span
        className={`${s.circle} rounded-full flex items-center justify-center shrink-0 transition-all duration-200 ${
          selected ? 'scale-105 shadow-xs' : ''
        }`}
        style={{
          backgroundColor: meta.circleBg,
          boxShadow: selected ? `0 0 0 2px #FAFAF6, 0 0 0 4px ${meta.activeRing}` : undefined,
        }}
      >
        <MoodFaceIcon mood={meta.id} className={s.icon} />
      </span>
      {showLabel && (
        <span className={`${s.text} font-medium text-[#42483F] leading-none`}>
          {label ?? meta.label}
        </span>
      )}
    </span>
  );
};

export const TomatoIllustration: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6',
}) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path
      d="M16 7.5C16 7.5 14 4.5 11.5 5.2C13 6.5 13.8 7.8 14.3 8.8"
      stroke="#5C7D4C"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16 8.2C16.8 6.2 18.8 4.8 20.8 5.4C19.5 6.8 18.2 7.8 17.3 8.8"
      stroke="#5C7D4C"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16 9C10.4 9 6.5 12.8 6.5 18C6.5 23.2 10.4 26.8 16 26.8C21.6 26.8 25.5 23.2 25.5 18C25.5 12.8 21.6 9 16 9Z"
      fill="#DF6D51"
    />
    <path
      d="M11 13.5C9.8 14.5 9.2 16 9.3 17.5"
      stroke="#F7B7A6"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    <path
      d="M13 9.3C14.5 10.4 17.5 10.4 19 9.3"
      stroke="#5C7D4C"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

export default MoodFaceIcon;
