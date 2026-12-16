import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_HOME_FILTER_TAGS,
  DEFAULT_MOOD_TAGS,
  DEFAULT_USER_PROFILE,
  FITNESS_GOAL_META,
  FITNESS_MEAL_POOL,
  INITIAL_CHALLENGES,
  INITIAL_CHECKINS,
  INITIAL_CREATIVES,
  INITIAL_DM_THREADS,
  INITIAL_DRAFTS,
  INITIAL_FRIDGE_ITEMS,
  INITIAL_FRIENDS,
  INITIAL_INGREDIENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_RECIPES,
  INITIAL_RESTAURANTS,
  INITIAL_SEASONAL_DISHES,
  INITIAL_SHOWCASE,
} from '../../frontend/src/data/mockData.ts';
import { RECIPE_VIDEO_CATALOG } from '../../frontend/src/data/videoCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outPath = path.resolve(__dirname, '../src/db/seedCatalog.json');

const payload = {
  generatedAt: new Date().toISOString(),
  DEFAULT_USER_PROFILE,
  DEFAULT_MOOD_TAGS,
  DEFAULT_HOME_FILTER_TAGS,
  FITNESS_GOAL_META,
  FITNESS_MEAL_POOL,
  INITIAL_INGREDIENTS,
  INITIAL_RECIPES,
  RECIPE_VIDEO_CATALOG,
  INITIAL_FRIDGE_ITEMS,
  INITIAL_CHALLENGES,
  INITIAL_CREATIVES,
  INITIAL_DM_THREADS,
  INITIAL_SEASONAL_DISHES,
  INITIAL_RESTAURANTS,
  INITIAL_POSTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_FRIENDS,
  INITIAL_DRAFTS,
  INITIAL_CHECKINS,
  INITIAL_SHOWCASE,
};

fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
console.log(
  `Synced seedCatalog.json: ${INITIAL_INGREDIENTS.length} ingredients, ${INITIAL_RECIPES.length} recipes, ${RECIPE_VIDEO_CATALOG.length} videos, ${INITIAL_POSTS.length} posts.`
);
