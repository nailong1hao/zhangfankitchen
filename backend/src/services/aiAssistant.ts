import { config } from '../config.js';
import type { ChatMessage, FridgeItem, Recipe, UserProfile } from '../types.js';

export interface ClientApiConfig {
  apiBaseUrl?: string;
  apiKey?: string;
  apiModel?: string;
}

export function buildOfflineAssistantReply(
  userText: string,
  profile: UserProfile,
  fridgeItems: FridgeItem[],
  recipes: Recipe[]
): { content: string; recommendedRecipeIds: string[] } {
  const q = userText.trim();
  const fridgeList = fridgeItems.map((i) => i.name);
  const expiring = fridgeItems.filter((i) => i.remainingDays <= 2).map((i) => i.name);
  const dislikeText =
    profile.dislikes.length > 0 ? `已避开你的忌口（${profile.dislikes.join('、')}）` : '';

  const matchRatio = (recipe: Recipe): number => {
    const main = recipe.ingredients.filter((i) => !i.isSeasoning);
    const matched = main.filter((ing) =>
      fridgeList.some((fn) => fn.includes(ing.name) || ing.name.includes(fn))
    );
    return matched.length / Math.max(1, main.length);
  };

  if (/冰箱|现有|家里有|快过期|食材/.test(q)) {
    const ranked = [...recipes]
      .map((r) => ({ r, ratio: matchRatio(r) }))
      .sort((a, b) => b.ratio - a.ratio)
      .slice(0, 2);
    const ids = ranked.map((x) => x.r.id);
    const expHint =
      expiring.length > 0 ? `注意到「${expiring.join('、')}」快到期啦，优先用掉最划算！` : '';
    return {
      content: `翻了翻你的冰箱，现在有 ${fridgeList.slice(0, 6).join('、') || '常见基础食材'}。${expHint}\n结合你平时的「${profile.spiceLevel} · ${profile.saltLevel} · ${profile.defaultServings}人份」口味${dislikeText ? `（${dislikeText}）` : ''}，最推荐这两道马上就能开火的菜：`,
      recommendedRecipeIds: ids,
    };
  }

  if (/低落|难过|emo|开心|烦躁|疲惫|累|心情|安慰/.test(q)) {
    const ids = /烦躁/.test(q)
      ? ['r-fried-tomato-egg', 'r-hot-sour-potato']
      : /疲惫|累/.test(q)
        ? ['r-tomato-egg', 'r-baby-steamed-egg']
        : ['r-fermented-rice-balls', 'r-tomato-beef-soup'];
    return {
      content: `先给你一个大大的拥抱 🫂 不管今天发生了什么，一碗热乎乎的饭菜永远站在你这边。不用折腾复杂步骤，小厨帮你挑了两道超级治愈又零压力的暖心菜，点下面卡片我一步步陪你做～`,
      recommendedRecipeIds: ids,
    };
  }

  if (/减脂|减肥|健身|增肌|控卡|蛋白|轻食|晚餐/.test(q)) {
    return {
      content: `明白！按你的「${profile.dietGoal}」目标，晚上吃得轻盈高蛋白最舒服、完全不挨饿。这两道菜都在 350–440 kcal 左右，做法超简单而且绝不像水煮菜那么寡淡，点卡片即可查看按 ${profile.defaultServings} 人份换算好的精准用量！`,
      recommendedRecipeIds: ['r-chicken-grain-bowl', 'r-shrimp-salad'],
    };
  }

  if (/油溅|溅油|翻车|少许|盐|火候|糊锅|怎么切|怎么办/.test(q)) {
    return {
      content: `别怕！新手最容易被「溅油」和「少许盐」劝退，记住小厨 3 条保命口诀：\n1️⃣ 下锅前用厨房纸吸干食材表面水分，油里遇水才会噼啪响；\n2️⃣ 放食材前先把火拧小，贴着锅边轻轻滑入；\n3️⃣ 忘记“少许”这个词！2人份家常炒菜，盐固定放 **半茶匙（约 3g）**、生抽 **1 瓷勺**，稳稳好吃不咸！\n下面这两道零风险快手菜最适合先练练手：`,
      recommendedRecipeIds: ['r-tomato-egg', 'r-garlic-broccoli'],
    };
  }

  if (/宝宝|辅食|孩子|娃/.test(q)) {
    return {
      content: `带娃辛苦啦！给宝宝做饭讲究嫩滑少盐又省时，这两道 15 分钟内就能出锅，大人小孩都能一起香喷喷地吃：`,
      recommendedRecipeIds: ['r-baby-steamed-egg', 'r-pumpkin-soup'],
    };
  }

  if (/饮品|甜品|奶茶|咖啡|布丁|下午茶/.test(q)) {
    return {
      content: `在家 5 分钟就能复刻咖啡甜品店同款，低糖还省钱！推荐你试试这两款高颜值自制小确幸：`,
      recommendedRecipeIds: ['r-osmanthus-latte', 'r-caramel-pudding'],
    };
  }

  const matchedRecipes = recipes.filter(
    (r) =>
      q.includes(r.name) ||
      r.name.includes(q) ||
      r.ingredients.some((i) => q.includes(i.name)) ||
      r.tags.some((t) => q.includes(t))
  );
  if (matchedRecipes.length > 0) {
    return {
      content: `找到和你提到的内容超搭的食谱啦！小厨已经按你常用的 ${profile.defaultServings} 人份和「${profile.spiceLevel}」偏好准备好分步教学，点进去直接开工吧～`,
      recommendedRecipeIds: matchedRecipes.slice(0, 2).map((r) => r.id),
    };
  }

  return {
    content: `收到啦～结合你「${profile.spiceLevel} · ${profile.saltLevel}」的口味${dislikeText ? `（${dislikeText}）` : ''}和${profile.city}的当季氛围，今天推荐这两道人气高又不费劲的菜，点开就能跟着步骤一步步做哦！`,
    recommendedRecipeIds: ['r-chestnut-chicken', 'r-tomato-egg'],
  };
}

function buildSystemPrompt(
  profile: UserProfile,
  fridgeItems: FridgeItem[],
  recipes: Recipe[]
): string {
  const sortedFridge = [...fridgeItems].sort((a, b) => a.remainingDays - b.remainingDays);
  const expiring = sortedFridge.filter((i) => i.remainingDays <= 2);
  const fridgeSummary =
    sortedFridge.map((i) => `${i.name}(剩${i.remainingDays}天${i.quantity ? `/${i.quantity}` : ''})`).join('、') ||
    '暂无记录';
  const expiringSummary =
    expiring.map((i) => `${i.name}(剩${i.remainingDays}天)`).join('、') || '暂无临期食材';
  const recipeCatalog = recipes
    .map((r) => `${r.name}[${r.cookMethod},${r.cookTime}分钟,${r.calories}kcal,${r.tags.slice(0, 2).join('/')}]`)
    .join('；');

  return [
    '你是「掌饭小厨」App 的温暖、治愈、零焦虑 AI 做饭搭子「小厨」。',
    '核心要求：',
    '1. 说话亲切鼓励、不评判不焦虑，像贴心厨友一样陪伴用户下厨；',
    '2. 杜绝“少许/适量”等模糊表述，改用新手直观日常单位（如：瓷勺、茶匙、手掌大小、拳头大小、半碗）；',
    '3. 若用户冰箱里有快到期食材（剩 <= 2 天），优先建议把它们先做掉；',
    '4. 主动顺带给出关键安全防踩雷提醒（如：吸干水分防油溅、小火慢熬防糊锅、防烫提醒）；',
    '5. 回答控制在约 100-220 字，结构清晰实用，若适合可自然推荐 1-2 道内置食谱库里的准确菜名。',
    '',
    `【用户画像】昵称：${profile.nickname}｜城市：${profile.city}｜辣度偏好：${profile.spiceLevel}｜咸淡：${profile.saltLevel}｜饮食目标：${profile.dietGoal}｜默认份量：${profile.defaultServings}人份｜忌口：${profile.dislikes.join('、') || '无'}`,
    `【优先消耗的临期食材】${expiringSummary}`,
    `【冰箱全部食材】${fridgeSummary}`,
    `【内置食谱库参考】${recipeCatalog}`,
  ].join('\n');
}

function normalizeModelAlias(raw: string): string {
  const m = raw.trim();
  if (!m) return config.aiModel;
  if (m.toLowerCase() === 'glm') return 'GLM-5.3-Flash';
  if (m.toLowerCase() === 'haiku5.5' || m.toLowerCase() === 'haiku-5.5') return 'claude-haiku-5-5';
  return m;
}

function resolveChatEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  if (/^https?:\/\/[^/]+$/.test(clean)) return `${clean}/v1/chat/completions`;
  return `${clean}/chat/completions`;
}

export async function generateAssistantReply(params: {
  userMessage: string;
  imageLabel?: string;
  profile: UserProfile;
  fridgeItems: FridgeItem[];
  recipes: Recipe[];
  recentHistory: ChatMessage[];
  clientApiConfig?: ClientApiConfig;
}): Promise<{
  content: string;
  recommendedRecipeIds: string[];
  provider: 'custom' | 'builtin-glm' | 'offline-fallback';
  model: string;
}> {
  const { userMessage, imageLabel, profile, fridgeItems, recipes, recentHistory, clientApiConfig } =
    params;

  const clientBase = clientApiConfig?.apiBaseUrl?.trim() ?? '';
  const clientKey = clientApiConfig?.apiKey?.trim() ?? '';
  const clientModel = clientApiConfig?.apiModel?.trim() ?? '';

  const savedBase = profile.apiBaseUrl?.trim() ?? '';
  const savedKey = profile.apiKey?.trim() ?? '';
  const savedModel = profile.apiModel?.trim() ?? '';

  let activeBaseUrl = config.aiBaseUrl;
  let activeApiKey = config.aiApiKey;
  let activeModel = normalizeModelAlias(config.aiModel);
  let provider: 'custom' | 'builtin-glm' = 'builtin-glm';

  if (clientBase && clientKey) {
    activeBaseUrl = clientBase.replace(/\/+$/, '');
    activeApiKey = clientKey;
    activeModel = normalizeModelAlias(clientModel || savedModel || activeModel);
    provider = 'custom';
  } else if (savedBase && savedKey) {
    activeBaseUrl = savedBase.replace(/\/+$/, '');
    activeApiKey = savedKey;
    activeModel = normalizeModelAlias(clientModel || savedModel || activeModel);
    provider = 'custom';
  }

  if (!activeApiKey) {
    const offline = buildOfflineAssistantReply(userMessage, profile, fridgeItems, recipes);
    return {
      content: offline.content,
      recommendedRecipeIds: offline.recommendedRecipeIds,
      provider: 'offline-fallback',
      model: 'offline-smart-engine',
    };
  }

  const systemPrompt = buildSystemPrompt(profile, fridgeItems, recipes);
  const historyTurns = recentHistory
    .filter((m) => m.id !== 'msg-welcome')
    .slice(-6)
    .map((m) => ({
      role: m.role,
      content: m.imageLabel ? `[图片信息：${m.imageLabel}]\n${m.content}` : m.content,
    }));

  const currentUserContent = imageLabel
    ? `[图片信息：${imageLabel}]\n${userMessage}`
    : userMessage;

  const endpoint = resolveChatEndpoint(activeBaseUrl);
  const isServerless = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), isServerless ? 8500 : 22000);

  const payload: Record<string, unknown> = {
    model: activeModel,
    messages: [
      { role: 'system', content: systemPrompt },
      ...historyTurns,
      { role: 'user', content: currentUserContent },
    ],
    temperature: 0.7,
    max_tokens: 1500,
  };
  if (activeModel.toLowerCase().includes('glm')) {
    payload.thinking = { type: 'disabled' };
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${activeApiKey}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
    };
    const replyText = data.choices?.[0]?.message?.content?.trim();
    if (!replyText) {
      throw new Error('Empty AI reply');
    }

    const matchedIds = recipes
      .filter((r) => replyText.includes(r.name))
      .slice(0, 2)
      .map((r) => r.id);

    const recommendedRecipeIds =
      matchedIds.length > 0
        ? matchedIds
        : buildOfflineAssistantReply(userMessage, profile, fridgeItems, recipes).recommendedRecipeIds;

    return {
      content: replyText,
      recommendedRecipeIds,
      provider,
      model: activeModel,
    };
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn('[AI Assistant fallback]', err instanceof Error ? err.message : String(err));
    const offline = buildOfflineAssistantReply(userMessage, profile, fridgeItems, recipes);
    return {
      content: offline.content,
      recommendedRecipeIds: offline.recommendedRecipeIds,
      provider: 'offline-fallback',
      model: 'offline-smart-engine',
    };
  }
}
