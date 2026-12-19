import React, { useEffect, useState } from 'react';
import { ChefHat, Utensils } from 'lucide-react';
import type { FoodArtKind } from '../types';

interface FoodArtProps {
  kind: FoodArtKind | string;
  className?: string;
  rounded?: string;
  showSteam?: boolean;
}

interface FoodPhotoMeta {
  src: string;
  label: string;
  bg: string;
}

const DEFAULT_FOOD_PHOTO: FoodPhotoMeta = {
  src: '/assets/food/tomato-egg.jpg',
  label: '番茄炒蛋',
  bg: '#FAF5EC',
};

/**
 * 18 道实拍美食摄影素材映射（位于 public/assets/food/）
 */
const FOOD_PHOTO_MAP: Record<FoodArtKind, FoodPhotoMeta> = {
  'tomato-egg': {
    src: '/assets/food/tomato-egg.jpg',
    label: '番茄炒蛋',
    bg: '#FAF5EC',
  },
  'fried-tomato-egg': {
    src: '/assets/food/fried-tomato-egg.jpg',
    label: '番茄脆煎蛋',
    bg: '#F9F2EA',
  },
  'steamed-fish': {
    src: '/assets/food/steamed-fish.jpg',
    label: '清蒸鲈鱼',
    bg: '#EFF5EE',
  },
  'chicken-grain-bowl': {
    src: '/assets/food/chicken-grain-bowl.jpg',
    label: '香煎鸡胸杂粮碗',
    bg: '#F2F5ED',
  },
  'oat-egg-plate': {
    src: '/assets/food/oat-egg-plate.jpg',
    label: '暖心燕麦水煮蛋早餐盘',
    bg: '#FAF6EE',
  },
  'chestnut-chicken': {
    src: '/assets/food/chestnut-chicken.jpg',
    label: '板栗焖鸡',
    bg: '#F8F1E8',
  },
  'fermented-rice-balls': {
    src: '/assets/food/fermented-rice-balls.jpg',
    label: '桂花酒酿小圆子',
    bg: '#FAF4EE',
  },
  'tomato-beef-soup': {
    src: '/assets/food/tomato-beef-soup.jpg',
    label: '番茄牛腩汤',
    bg: '#FAF2EC',
  },
  'baby-steamed-egg': {
    src: '/assets/food/baby-steamed-egg.jpg',
    label: '嫩滑蒸蛋羹',
    bg: '#FBF7EC',
  },
  'garlic-broccoli': {
    src: '/assets/food/garlic-broccoli.jpg',
    label: '蒜蓉西兰花',
    bg: '#EEF4EC',
  },
  'hot-sour-potato': {
    src: '/assets/food/hot-sour-potato.jpg',
    label: '酸辣土豆丝',
    bg: '#FAF5EB',
  },
  'mango-pomelo-sago': {
    src: '/assets/food/mango-pomelo-sago.jpg',
    label: '杨枝甘露',
    bg: '#FBF6E9',
  },
  'osmanthus-latte': {
    src: '/assets/food/osmanthus-latte.jpg',
    label: '桂花蜜拿铁',
    bg: '#F8F2EA',
  },
  'caramel-pudding': {
    src: '/assets/food/caramel-pudding.jpg',
    label: '焦糖烤布丁',
    bg: '#FAF3EA',
  },
  'pumpkin-soup': {
    src: '/assets/food/pumpkin-soup.jpg',
    label: '奶油烤南瓜浓汤',
    bg: '#FBF4EB',
  },
  'avocado-toast': {
    src: '/assets/food/avocado-toast.jpg',
    label: '牛油果水波蛋吐司',
    bg: '#EFF4EC',
  },
  'shrimp-salad': {
    src: '/assets/food/shrimp-salad.jpg',
    label: '蒜香鲜虾沙拉碗',
    bg: '#F0F5EE',
  },
  'warm-noodle': {
    src: '/assets/food/warm-noodle.jpg',
    label: '番茄滑蛋暖心汤面',
    bg: '#F9F3EA',
  },
};

export const FoodArt: React.FC<FoodArtProps> = ({
  kind,
  className = 'w-full h-36',
  rounded,
  showSteam = false,
}) => {
  const mapped = (FOOD_PHOTO_MAP as Record<string, FoodPhotoMeta | undefined>)[kind];
  const meta: FoodPhotoMeta = mapped ?? {
    src: '',
    label: typeof kind === 'string' && kind.trim() && !kind.includes('-') ? kind.trim() : '精选家常菜',
    bg: '#E8EFE3',
  };
  const [failed, setFailed] = useState(!meta.src);

  useEffect(() => {
    setFailed(!meta.src);
  }, [meta.src]);

  const hasExplicitRounded =
    Boolean(rounded) || /\brounded(?:-[^\s]+)?\b/.test(className);

  return (
    <div
      className={`relative overflow-hidden select-none ${rounded ?? ''} ${className}`}
      style={{
        backgroundColor: meta.bg,
        borderRadius: hasExplicitRounded ? undefined : 'var(--r-media)',
      }}
    >
      {!failed && meta.src ? (
        <img
          src={meta.src}
          alt={meta.label}
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(true)}
          className="w-full h-full object-cover block"
        />
      ) : (
        <div
          role="img"
          aria-label={meta.label}
          className="w-full h-full flex flex-col items-center justify-center gap-1 bg-[#E8EFE3] text-[#526A46] px-2 text-center"
        >
          <Utensils className="w-4 h-4 opacity-75 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-semibold leading-tight line-clamp-2">
            {meta.label}
          </span>
        </div>
      )}

      {showSteam && !failed && meta.src && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/25 to-transparent"
        />
      )}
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
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imgSrc]);

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center rounded-2xl bg-[#E8EFE3] border border-[#91A982]/25 p-1 shrink-0 overflow-hidden ${className}`}
      aria-label="掌饭小厨形象"
    >
      {imgError ? (
        <ChefHat className="w-1/2 h-1/2 text-[#526A46]" aria-hidden="true" />
      ) : (
        <img
          src={imgSrc}
          alt="掌饭小厨"
          draggable={false}
          onError={() => setImgError(true)}
          className="w-full h-full object-contain select-none pointer-events-none"
        />
      )}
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
