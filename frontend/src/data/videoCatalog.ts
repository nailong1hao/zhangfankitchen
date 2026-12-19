import type { RecipeVideoItem } from '../types';

export const GITHUB_COOK_SOURCE_REPO = 'github.com/zjc17/cook.zhangjc.tech';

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
 * - 3 条本地轻量化真实烹饪实拍视频（public/videos/*.mp4，支持 MediaPipe 手势 100% 控播）
 * - 20 条真实可访问教学视频，覆盖全部 16 道食谱（100% 一对一对应）
 */
export const RECIPE_VIDEO_CATALOG: RecipeVideoItem[] = [
  BUILTIN_MP4_CLIPS.wok,
  BUILTIN_MP4_CLIPS.simmer,
  BUILTIN_MP4_CLIPS.prep,

  // 1. r-tomato-egg 番茄炒蛋
  {
    id: 'vid-bili-tomato-egg-2',
    recipeId: 'r-tomato-egg',
    title: '6阶番茄炒蛋（厨师长分享6种做法）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1Py4y1S7EF',
    bvid: 'BV1Py4y1S7EF',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '美食作家王刚R',
    durationLabel: '08:23',
    tags: ['炒锅', '进阶技巧', '视频教程'],
  },
  {
    id: 'vid-bili-tomato-egg-1',
    recipeId: 'r-tomato-egg',
    title: '番茄炒蛋（先炒番茄还是先炒蛋？嫩滑下饭做法）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1rf4y1872R',
    bvid: 'BV1rf4y1872R',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '圆子小厨',
    durationLabel: '00:54',
    tags: ['炒锅', '新手必学', '视频教程'],
  },

  // 2. r-fried-tomato-egg 番茄炸蛋
  {
    id: 'vid-bili-fried-tomato-egg-1',
    recipeId: 'r-fried-tomato-egg',
    title: '炸蛋与鸡蛋多阶做法（糖醋荷包蛋/爆汁炸蛋）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1TT4y127vu',
    bvid: 'BV1TT4y127vu',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '泡厨房的顾小胖',
    durationLabel: '18:01',
    tags: ['炒锅', '炸蛋', '视频教程'],
  },

  // 3. r-chicken-grain-bowl 香煎嫩鸡胸杂粮饭
  {
    id: 'vid-bili-chicken-grain-1',
    recipeId: 'r-chicken-grain-bowl',
    title: '黑椒鸡胸肉（嫩滑不柴，搭配低脂波奇杂粮饭）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1PX4y1V7S3',
    bvid: 'BV1PX4y1V7S3',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '长得像美食博主的女人',
    durationLabel: '05:28',
    tags: ['健身减脂', '高蛋白', '视频教程'],
  },
  {
    id: 'vid-bili-chicken-grain-2',
    recipeId: 'r-chicken-grain-bowl',
    title: '黄瓜鸡胸肉（低卡低脂、肉质不柴快手做法）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1BF41137JV',
    bvid: 'BV1BF41137JV',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '懒懒一定要瘦',
    durationLabel: '00:37',
    tags: ['低卡快手', '鸡胸肉', '视频教程'],
  },

  // 4. r-oat-egg-plate 元气燕麦蛋蔬套餐
  {
    id: 'vid-bili-oat-egg-1',
    recipeId: 'r-oat-egg-plate',
    title: '5分钟出炉！3款快手营养燕麦粥早餐',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1cF411Y7pd',
    bvid: 'BV1cF411Y7pd',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '贝果儿姑娘',
    durationLabel: '04:11',
    tags: ['元气早餐', '燕麦', '视频教程'],
  },
  {
    id: 'vid-bili-oat-egg-2',
    recipeId: 'r-oat-egg-plate',
    title: '鸡蛋芝士培根吐司（快手元气蛋蔬早餐盘）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1hv411E7RW',
    bvid: 'BV1hv411E7RW',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: 'Melinis料理教室',
    durationLabel: '02:53',
    tags: ['早餐盘', '鸡蛋', '视频教程'],
  },

  // 5. r-chestnut-chicken 北京秋日板栗烧鸡
  {
    id: 'vid-bili-chestnut-chicken-1',
    recipeId: 'r-chestnut-chicken',
    title: '不放一滴水版烧鸡（鸡肉嫩滑入味家常做法）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1T54y1U7Cu',
    bvid: 'BV1T54y1U7Cu',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '悠悠食记',
    durationLabel: '02:00',
    tags: ['烧鸡', '零失败', '视频教程'],
  },

  // 6. r-tomato-beef-soup 暖胃西红柿牛肉汤
  {
    id: 'vid-bili-tomato-beef-1',
    recipeId: 'r-tomato-beef-soup',
    title: '番茄牛腩软烂入味做法（浓汤红润有颗粒感）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV18i4y1g7sp',
    bvid: 'BV18i4y1g7sp',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '添饭小哥哥',
    durationLabel: '02:39',
    tags: ['汤锅慢炖', '西红柿牛腩', '视频教程'],
  },
  {
    id: 'vid-bili-tomato-beef-2',
    recipeId: 'r-tomato-beef-soup',
    title: '秋冬暖身番茄牛肉罗宋汤（一锅端家常汤）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV16Q4y1m7nU',
    bvid: 'BV16Q4y1m7nU',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '龙帅食堂',
    durationLabel: '01:41',
    tags: ['暖胃热汤', '牛肉', '视频教程'],
  },

  // 7. r-baby-steamed-egg 如布丁般快手宝宝蒸蛋
  {
    id: 'vid-bili-baby-egg-1',
    recipeId: 'r-baby-steamed-egg',
    title: '蒸蛋羹（软嫩滑口、科学水蛋比零蜂窝教程）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1Wt411Z7td',
    bvid: 'BV1Wt411Z7td',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '小高姐的魔法调料',
    durationLabel: '02:47',
    tags: ['宝宝辅食', '零蜂窝', '视频教程'],
  },
  {
    id: 'vid-bili-baby-egg-2',
    recipeId: 'r-baby-steamed-egg',
    title: '蒸蛋羹（硬核0失败版：50+个蛋总结必胜法宝）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1x441117r4',
    bvid: 'BV1x441117r4',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '喃猫小厨房',
    durationLabel: '09:34',
    tags: ['嫩如布丁', '新手友好', '视频教程'],
  },

  // 8. r-garlic-broccoli 清脆蒜蓉西兰花
  {
    id: 'vid-bili-garlic-broccoli-1',
    recipeId: 'r-garlic-broccoli',
    title: '蒜蓉西兰花（翠绿不发黄、爽脆少油秘诀）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1fy4y1W7z5',
    bvid: 'BV1fy4y1W7z5',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '小高姐的魔法调料',
    durationLabel: '03:22',
    tags: ['低卡高纤', '蒜蓉快炒', '视频教程'],
  },

  // 9. r-hot-sour-potato 爽脆酸辣土豆丝
  {
    id: 'vid-bili-hot-sour-potato-1',
    recipeId: 'r-hot-sour-potato',
    title: '酸辣土豆丝（大厨分享根根清脆不粘锅做法）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1wq4y1W7QA',
    bvid: 'BV1wq4y1W7QA',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '第一大厨',
    durationLabel: '02:32',
    tags: ['下饭素菜', '炒锅快炒', '视频教程'],
  },

  // 10. r-caramel-pudding 丝滑焦糖牛奶布丁
  {
    id: 'vid-bili-caramel-pudding-1',
    recipeId: 'r-caramel-pudding',
    title: '最简单的焦糖布丁做法，入口即化细腻丝滑',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1DZ4y1A7fK',
    bvid: 'BV1DZ4y1A7fK',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '甜阿饮',
    durationLabel: '02:27',
    tags: ['治愈甜品', '焦糖布丁', '视频教程'],
  },

  // 11. r-pumpkin-soup 暖身奶油贝贝南瓜汤
  {
    id: 'vid-bili-pumpkin-soup-1',
    recipeId: 'r-pumpkin-soup',
    title: '暖身奶油贝贝南瓜浓汤做法',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1uL4y1e7dY',
    bvid: 'BV1uL4y1e7dY',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '我是miso不是miniso',
    durationLabel: '02:03',
    tags: ['低卡暖汤', '汤锅', '视频教程'],
  },

  // 12. r-shrimp-salad 鲜虾牛油果温沙拉
  {
    id: 'vid-bili-shrimp-salad-1',
    recipeId: 'r-shrimp-salad',
    title: '西兰花炒虾仁（清淡高蛋白轻食虾仁处理参考）',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1nv411B78i',
    bvid: 'BV1nv411B78i',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '潮州山哥',
    durationLabel: '02:33',
    tags: ['高蛋白', '轻食减脂', '视频教程'],
  },

  // 13. r-steamed-fish 清蒸鲜嫩鲈鱼
  {
    id: 'vid-bili-steamed-fish-1',
    recipeId: 'r-steamed-fish',
    title: '清蒸鲈鱼保姆级教程，鲜嫩不腥家常做法',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1X142147uM',
    bvid: 'BV1X142147uM',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '吃货上海小阿姨',
    durationLabel: '05:28',
    tags: ['汤锅清蒸', '鲜嫩不腥', '视频教程'],
  },

  // 14. r-fermented-rice-balls 桂花酒酿小圆子
  {
    id: 'vid-bili-fermented-rice-balls-1',
    recipeId: 'r-fermented-rice-balls',
    title: '酒酿小圆子家常做法，淡淡酒香暖胃香甜',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1k3411K72T',
    bvid: 'BV1k3411K72T',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '美食杰说',
    durationLabel: '02:07',
    tags: ['暖胃甜汤', '秋日时令', '视频教程'],
  },

  // 15. r-mango-pomelo-sago 手冲清爽杨枝甘露
  {
    id: 'vid-bili-mango-pomelo-sago-1',
    recipeId: 'r-mango-pomelo-sago',
    title: '夏日解暑良品杨枝甘露，在家复刻甜品店做法',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV17s411A75a',
    bvid: 'BV17s411A75a',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: 'czyuki',
    durationLabel: '02:17',
    tags: ['免开火', '创意饮品', '视频教程'],
  },

  // 16. r-osmanthus-latte 金秋桂花燕麦拿铁
  {
    id: 'vid-bili-osmanthus-latte-1',
    recipeId: 'r-osmanthus-latte',
    title: '桂花燕麦拿铁自制教程，秋日香气满满',
    kind: 'bilibili',
    url: 'https://www.bilibili.com/video/BV1q1421d7Wm',
    bvid: 'BV1q1421d7Wm',
    sourceRepo: GITHUB_COOK_SOURCE_REPO,
    author: '气温零下七度',
    durationLabel: '02:00',
    tags: ['免开火', '秋日特调', '视频教程'],
  },
];

const SIMMER_RECIPE_IDS = new Set([
  'r-steamed-fish',
  'r-oat-egg-plate',
  'r-fermented-rice-balls',
  'r-tomato-beef-soup',
  'r-baby-steamed-egg',
  'r-pumpkin-soup',
]);

const PREP_RECIPE_IDS = new Set([
  'r-garlic-broccoli',
  'r-mango-pomelo-sago',
  'r-osmanthus-latte',
  'r-caramel-pudding',
  'r-shrimp-salad',
]);

/**
 * 为任意食谱匹配最贴切的内置轻量实拍 MP4（确保 16 道食谱均可体验 MediaPipe 手势全控真视频）
 */
export function getDefaultMp4ForRecipe(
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
 * 获取某道菜谱的视频列表（优先从静态目录匹配；若该菜暂无直接绑定的 MP4，则自动补充同烹饪方式的实拍 MP4 兜底）
 */
export function getFallbackVideosForRecipe(
  recipeId: string,
  cookMethod?: string
): RecipeVideoItem[] {
  const matched = RECIPE_VIDEO_CATALOG.filter((item) => item.recipeId === recipeId);
  const hasMp4 = matched.some((item) => item.kind === 'mp4');
  if (hasMp4) return matched;
  return [getDefaultMp4ForRecipe(recipeId, cookMethod), ...matched];
}

/**
 * 生成 B 站官方嵌入播放器 iframe URL（支持宽屏、高清、默认关闭弹幕且默认有声）
 */
export function getBilibiliEmbedUrl(bvid: string): string {
  return `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&as_wide=1&high_quality=1&danmaku=0&autoplay=0&muted=0`;
}
