import React, { Suspense, lazy } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { ChefMascot } from './components/FoodArt';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { IngredientsPage } from './pages/IngredientsPage';
import { RecipesPage } from './pages/RecipesPage';
import { CommunityPage } from './pages/CommunityPage';
import { MePage } from './pages/MePage';

// 非首屏二级页面按需懒加载，减小首屏主包体积
const OnboardingPage = lazy(() => import('./pages/OnboardingPage'));
const FitnessPlanPage = lazy(() => import('./pages/FitnessPlanPage'));
const ChallengePage = lazy(() => import('./pages/ChallengePage'));
const CreativePage = lazy(() => import('./pages/CreativePage'));
const SeasonalEatPage = lazy(() => import('./pages/SeasonalEatPage'));
const CookingGamePage = lazy(() => import('./pages/CookingGamePage'));
const RecipeLearnPage = lazy(() => import('./pages/RecipeLearnPage'));
const AssistantPage = lazy(() => import('./pages/AssistantPage'));
const DirectMessagesPage = lazy(() => import('./pages/DirectMessagesPage'));
const CityPickerPage = lazy(() => import('./pages/CityPickerPage'));

const PageLoadingFallback: React.FC<{ message?: string }> = ({ message = '正在打开页面…' }) => (
  <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#FAFAF6]">
    <div className="w-14 h-14 rounded-[20px] bg-[#E8EFE3] border border-[#91A982]/25 flex items-center justify-center shadow-[0_8px_20px_rgba(66,72,63,0.06)]">
      <ChefMascot mood="thinking" size={40} />
    </div>
    <p className="text-[12.5px] font-medium text-[#687063]">{message}</p>
  </div>
);

const RouteRenderer: React.FC = () => {
  const { authUser, authLoading, bootstrapError, retryBootstrap, logout, currentRoute } = useApp();

  if (authLoading) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3.5 p-6 text-center bg-[#FAFAF6]">
        <div className="w-18 h-18 rounded-[24px] bg-[#E8EFE3] border border-[#91A982]/25 flex items-center justify-center shadow-[0_10px_28px_rgba(66,72,63,0.08)]">
          <ChefMascot mood="thinking" size={50} />
        </div>
        <div className="space-y-1">
          <p className="text-[13.5px] font-medium text-[#687063]">
            正在同步厨房数据…
          </p>
        </div>
        <div className="w-28 h-1.5 rounded-full bg-[#E8EFE3] overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#91A982] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!authUser && bootstrapError) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-4 p-6 text-center bg-[#FAFAF6]">
        <div className="w-16 h-16 rounded-[22px] bg-[#FDF1E8] border border-[#E99A68]/30 flex items-center justify-center shadow-[0_8px_22px_rgba(66,72,63,0.08)]">
          <ChefMascot mood="thinking" size={44} />
        </div>
        <div className="space-y-1.5 max-w-[280px]">
          <h2 className="text-[16px] font-bold text-[#42483F]">网络连接暂时中断</h2>
          <p className="text-[12.5px] text-[#687063] leading-relaxed">{bootstrapError}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={retryBootstrap}
            className="px-5 py-2.5 rounded-full bg-[#91A982] hover:bg-[#7F9870] text-white text-[13px] font-bold cursor-pointer transition-colors"
          >
            重新连接
          </button>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2.5 rounded-full bg-[#E8EFE3] hover:bg-[#DCE7D5] text-[#42483F] text-[13px] font-semibold cursor-pointer transition-colors"
          >
            返回登录页
          </button>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthPage />;
  }

  const renderRoute = () => {
    switch (currentRoute.name) {
      case 'onboarding':
        return <OnboardingPage />;
      case 'fitness-plan':
        return <FitnessPlanPage goal={currentRoute.goal} planId={currentRoute.planId} />;
      case 'challenge':
        return <ChallengePage />;
      case 'creative':
        return <CreativePage initialCategory={currentRoute.initialCategory} />;
      case 'seasonal':
        return <SeasonalEatPage />;
      case 'cooking-game':
        return <CookingGamePage initialIngredientNames={currentRoute.initialIngredientNames} />;
      case 'recipe-learn':
        return (
          <RecipeLearnPage
            recipeId={currentRoute.recipeId}
            initialServings={currentRoute.servings}
          />
        );
      case 'assistant':
        return <AssistantPage initialPrompt={currentRoute.initialPrompt} />;
      case 'messages':
        return <DirectMessagesPage initialPeerName={currentRoute.peerName} />;
      case 'city-picker':
        return <CityPickerPage />;
      case 'tab':
        switch (currentRoute.tab) {
          case 'ingredients':
            return <IngredientsPage />;
          case 'recipes':
            return <RecipesPage />;
          case 'community':
            return <CommunityPage />;
          case 'me':
            return <MePage />;
          case 'home':
          default:
            return <HomePage />;
        }
    }
  };

  // 按路由名 + 参数生成 key：同类型页面换参数（如助手页带新提问、创意页换分类）时重新挂载，
  // 避免沿用旧页面内部状态；页面自己 replaceRoute 调整的参数（健身计划的 planId、私信的 peerName）
  // 不计入 key，防止页面内操作导致整页重挂载丢失状态
  const routeKey = (() => {
    if (currentRoute.name === 'fitness-plan') {
      return `fitness-plan:${currentRoute.goal}`;
    }
    if (currentRoute.name === 'messages') {
      return 'messages';
    }
    return JSON.stringify(currentRoute);
  })();

  return (
    <Suspense fallback={<PageLoadingFallback />}>
      <React.Fragment key={routeKey}>{renderRoute()}</React.Fragment>
    </Suspense>
  );
};

export const App: React.FC = () => {
  return (
    <ToastProvider>
      <AppProvider>
        <AppShell>
          <RouteRenderer />
        </AppShell>
      </AppProvider>
    </ToastProvider>
  );
};

export default App;
