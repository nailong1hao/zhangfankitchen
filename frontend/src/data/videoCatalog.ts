import type { RecipeVideoItem } from '../types';

export const GITHUB_COOK_SOURCE_REPO = 'github.com/zjc17/cook.zhangjc.tech';
export const SELF_HOSTED_VIDEO_SOURCE = 'Mixkit CC0 · 掌饭小厨自托管实拍库';

export const BUILTIN_MP4_CLIPS = {
  wok: {
    id: 'vid-mp4-wok-stirfry',
    recipeId: 'r-tomato-egg',
    title: '中式炒锅大火翻炒实拍（手势全控）',
    kind: 'mp4' as const,
    url: '/videos/wok-stirfry.mp4',
    sourceRepo: 'public/videos (Mixkit CC0)',
    author: '掌饭小厨实拍库',
    durationLabel: '00:22',
    tags: ['本地实拍', '炒锅翻炒', '手势全控'],
  },
  simmer: {
    id: 'vid-mp4-simmer-pot',
    recipeId: 'r-tomato-beef-soup',
    title: '汤锅小火沸煮慢炖实拍（手势全控）',
    kind: 'mp4' as const,
    url: '/videos/simmer-pot.mp4',
    sourceRepo: 'public/videos (Mixkit CC0)',
    author: '掌饭小厨实拍库',
    durationLabel: '00:22',
    tags: ['本地实拍', '汤锅慢炖', '手势全控'],
  },
  prep: {
    id: 'vid-mp4-prep-chop',
    recipeId: 'r-garlic-broccoli',
    title: '砧板切配备菜刀工实拍（手势全控）',
    kind: 'mp4' as const,
    url: '/videos/prep-chop.mp4',
    sourceRepo: 'public/videos (Mixkit CC0)',
    author: '掌饭小厨实拍库',
    durationLabel: '00:12',
    tags: ['本地实拍', '切配备料', '手势全控'],
  },
} satisfies Record<'wok' | 'simmer' | 'prep', RecipeVideoItem>;

/**
 * 掌饭小厨视频目录（存入 SQLite `recipe_videos` 表的默认种子数据）
 * - 16 条自托管真实烹饪 MP4 实拍（/videos/recipes/<recipeId>.mp4），100% 覆盖全部 16 道食谱
 * - 全部支持原生 HTML5 <video> 秒开与 MediaPipe 隔空手势 100% 控播，断网或本地开发自动回退 Built-in 实拍片段
 */
export const RECIPE_VIDEO_CATALOG: RecipeVideoItem[] = [
  // 1. r-tomato-egg 番茄炒蛋
  {
    id: 'vid-mp4-r-tomato-egg',
    recipeId: 'r-tomato-egg',
    title: '番茄炒蛋 · 平底锅滑蛋翻炒实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-tomato-egg.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:10',
    tags: ['高清实拍', '手势全控', '炒锅快手'],
  },

  // 2. r-fried-tomato-egg 番茄炸蛋
  {
    id: 'vid-mp4-r-fried-tomato-egg',
    recipeId: 'r-fried-tomato-egg',
    title: '番茄炸蛋 · 热油煎蛋起泡实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-fried-tomato-egg.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:55',
    tags: ['高清实拍', '手势全控', '酥香炸蛋'],
  },

  // 3. r-chicken-grain-bowl 香煎嫩鸡胸杂粮饭
  {
    id: 'vid-mp4-r-chicken-grain-bowl',
    recipeId: 'r-chicken-grain-bowl',
    title: '香煎嫩鸡胸杂粮饭 · 少油香煎鸡胸实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-chicken-grain-bowl.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:59',
    tags: ['高清实拍', '手势全控', '健身减脂'],
  },

  // 4. r-oat-egg-plate 元气燕麦蛋蔬套餐
  {
    id: 'vid-mp4-r-oat-egg-plate',
    recipeId: 'r-oat-egg-plate',
    title: '元气燕麦蛋蔬套餐 · 营养早餐蛋盘实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-oat-egg-plate.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:08',
    tags: ['高清实拍', '手势全控', '元气早餐'],
  },

  // 5. r-chestnut-chicken 北京秋日板栗烧鸡
  {
    id: 'vid-mp4-r-chestnut-chicken',
    recipeId: 'r-chestnut-chicken',
    title: '北京秋日板栗烧鸡 · 浓郁焖煮鸡块实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-chestnut-chicken.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:33',
    tags: ['高清实拍', '手势全控', '秋日硬菜'],
  },

  // 6. r-tomato-beef-soup 暖胃西红柿牛肉汤
  {
    id: 'vid-mp4-r-tomato-beef-soup',
    recipeId: 'r-tomato-beef-soup',
    title: '暖胃西红柿牛肉汤 · 浓稠番茄炖汤实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-tomato-beef-soup.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:10',
    tags: ['高清实拍', '手势全控', '汤锅慢炖'],
  },

  // 7. r-baby-steamed-egg 如布丁般快手宝宝蒸蛋
  {
    id: 'vid-mp4-r-baby-steamed-egg',
    recipeId: 'r-baby-steamed-egg',
    title: '宝宝蒸鸡蛋 · 细腻打散蛋液实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-baby-steamed-egg.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:57',
    tags: ['高清实拍', '手势全控', '宝宝辅食'],
  },

  // 8. r-garlic-broccoli 清脆蒜蓉西兰花
  {
    id: 'vid-mp4-r-garlic-broccoli',
    recipeId: 'r-garlic-broccoli',
    title: '蒜蓉西兰花 · 大火快炒脆嫩时蔬实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-garlic-broccoli.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:29',
    tags: ['高清实拍', '手势全控', '蒜蓉快炒'],
  },

  // 9. r-hot-sour-potato 爽脆酸辣土豆丝
  {
    id: 'vid-mp4-r-hot-sour-potato',
    recipeId: 'r-hot-sour-potato',
    title: '酸辣土豆丝 · 新鲜土豆切配处理实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-hot-sour-potato.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:43',
    tags: ['高清实拍', '手势全控', '下饭素菜'],
  },

  // 10. r-caramel-pudding 丝滑焦糖牛奶布丁
  {
    id: 'vid-mp4-r-caramel-pudding',
    recipeId: 'r-caramel-pudding',
    title: '焦糖布丁 · 丝滑蛋奶布丁液搅拌实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-caramel-pudding.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:15',
    tags: ['高清实拍', '手势全控', '治愈甜品'],
  },

  // 11. r-pumpkin-soup 暖身奶油贝贝南瓜汤
  {
    id: 'vid-mp4-r-pumpkin-soup',
    recipeId: 'r-pumpkin-soup',
    title: '南瓜浓汤 · 暖胃蔬菜浓汤慢熬实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-pumpkin-soup.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:25',
    tags: ['高清实拍', '手势全控', '低卡暖汤'],
  },

  // 12. r-shrimp-salad 鲜虾牛油果温沙拉
  {
    id: 'vid-mp4-r-shrimp-salad',
    recipeId: 'r-shrimp-salad',
    title: '鲜虾沙拉 · 鲜嫩虾仁下锅烹制实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-shrimp-salad.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:23',
    tags: ['高清实拍', '手势全控', '轻食减脂'],
  },

  // 13. r-steamed-fish 清蒸鲜嫩鲈鱼
  {
    id: 'vid-mp4-r-steamed-fish',
    recipeId: 'r-steamed-fish',
    title: '清蒸鱼 · 鲜鱼蒸制火候查验实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-steamed-fish.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:29',
    tags: ['高清实拍', '手势全控', '鲜嫩清蒸'],
  },

  // 14. r-fermented-rice-balls 桂花酒酿小圆子
  {
    id: 'vid-mp4-r-fermented-rice-balls',
    recipeId: 'r-fermented-rice-balls',
    title: '酒酿丸子 · 锅中沸水煮丸子实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-fermented-rice-balls.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:12',
    tags: ['高清实拍', '手势全控', '暖胃甜汤'],
  },

  // 15. r-mango-pomelo-sago 手冲清爽杨枝甘露
  {
    id: 'vid-mp4-r-mango-pomelo-sago',
    recipeId: 'r-mango-pomelo-sago',
    title: '杨枝甘露 · 新鲜芒果切丁备料实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-mango-pomelo-sago.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:22',
    tags: ['高清实拍', '手势全控', '免开火甜品'],
  },

  // 16. r-osmanthus-latte 金秋桂花燕麦拿铁
  {
    id: 'vid-mp4-r-osmanthus-latte',
    recipeId: 'r-osmanthus-latte',
    title: '桂花拿铁 · 细腻奶泡咖啡拉花实拍',
    kind: 'mp4',
    url: '/videos/recipes/r-osmanthus-latte.mp4',
    sourceRepo: SELF_HOSTED_VIDEO_SOURCE,
    author: '掌饭小厨实拍库',
    durationLabel: '00:07',
    tags: ['高清实拍', '手势全控', '秋日特调'],
  },
];

const SIMMER_RECIPE_IDS = new Set([
  'r-steamed-fish',
  'r-oat-egg-plate',
  'r-fermented-rice-balls',
  'r-tomato-beef-soup',
  'r-baby-steamed-egg',
  'r-pumpkin-soup',
  'r-chestnut-chicken',
]);

const PREP_RECIPE_IDS = new Set([
  'r-garlic-broccoli',
  'r-mango-pomelo-sago',
  'r-osmanthus-latte',
  'r-caramel-pudding',
  'r-shrimp-salad',
]);

/**
 * 为任意食谱匹配最贴切的内置轻量实拍 MP4（作为离线/异常兜底，确保 16 道食谱始终可手势全控播放）
 */
export function getBuiltInVideoForRecipe(
  recipeId: string,
  cookMethod?: string
): RecipeVideoItem {
  if (cookMethod === '汤锅' || SIMMER_RECIPE_IDS.has(recipeId)) {
    return { ...BUILTIN_MP4_CLIPS.simmer, recipeId };
  }
  if (
    cookMethod === '免开火' ||
    cookMethod === '烤箱' ||
    PREP_RECIPE_IDS.has(recipeId)
  ) {
    return { ...BUILTIN_MP4_CLIPS.prep, recipeId };
  }
  return { ...BUILTIN_MP4_CLIPS.wok, recipeId };
}

/**
 * 兼容别名：返回内置轻量兜底实拍 MP4
 */
export function getDefaultMp4ForRecipe(
  recipeId: string,
  cookMethod?: string
): RecipeVideoItem {
  return getBuiltInVideoForRecipe(recipeId, cookMethod);
}

/**
 * 获取某道菜谱的视频列表：优先返回专属自托管 MP4（/videos/recipes/<recipeId>.mp4），
 * 若目录中无对应条目则平滑回退内置轻量实拍片段。
 */
export function getVideosForRecipe(
  recipeId: string,
  cookMethod?: string
): RecipeVideoItem[] {
  const matched = RECIPE_VIDEO_CATALOG.filter((item) => item.recipeId === recipeId);
  if (matched.length > 0) {
    const mp4First = [
      ...matched.filter((item) => item.kind === 'mp4'),
      ...matched.filter((item) => item.kind !== 'mp4'),
    ];
    return mp4First;
  }
  return [getBuiltInVideoForRecipe(recipeId, cookMethod)];
}

/**
 * 兼容旧调用名（RecipeLearnPage 等使用）
 */
export function getFallbackVideosForRecipe(
  recipeId: string,
  cookMethod?: string
): RecipeVideoItem[] {
  return getVideosForRecipe(recipeId, cookMethod);
}

/**
 * 生成 B 站官方嵌入播放器 iframe URL（仅当管理员手动配置外部 B 站链接时作为兼容兜底）
 */
export function getBilibiliEmbedUrl(bvid: string): string {
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&as_wide=1&high_quality=1&danmaku=0&autoplay=0&muted=0`;
}
