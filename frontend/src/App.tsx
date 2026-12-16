import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { ChefMascot } from './components/FoodArt';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { HomePage } from './pages/HomePage';
import { FitnessPlanPage } from './pages/FitnessPlanPage';
import { ChallengePage } from './pages/ChallengePage';
import { CreativePage } from './pages/CreativePage';
import { SeasonalEatPage } from './pages/SeasonalEatPage';
import { IngredientsPage } from './pages/IngredientsPage';
import { CookingGamePage } from './pages/CookingGamePage';
import { RecipesPage } from './pages/RecipesPage';
import { RecipeLearnPage } from './pages/RecipeLearnPage';
import { CommunityPage } from './pages/CommunityPage';
import { MePage } from './pages/MePage';
import { AssistantPage } from './pages/AssistantPage';
import { DirectMessagesPage } from './pages/DirectMessagesPage';
import { CityPickerPage } from './pages/CityPickerPage';

const RouteRenderer: React.FC = () => {
  const { authUser, authLoading, currentRoute } = useApp();

  if (authLoading) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center gap-3.5 p-6 text-center bg-[#FAFAF6]">
        <div className="w-18 h-18 rounded-[24px] bg-[#E8EFE3] border border-[#91A982]/25 flex items-center justify-center shadow-[0_10px_28px_rgba(66,72,63,0.08)]">
          <ChefMascot mood="thinking" size={50} />
        </div>
        <div className="space-y-1">
          <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#6E8760]">
            ZHANGFAN KITCHEN
          </div>
          <p className="text-[13.5px] font-medium text-[#687063]">
            正在同步你的专属奶油小厨数据…
          </p>
        </div>
        <div className="w-28 h-1.5 rounded-full bg-[#E8EFE3] overflow-hidden">
          <div className="h-full w-1/2 rounded-full bg-[#91A982] animate-pulse" />
        </div>
      </div>
    );
  }

  if (!authUser) {
    return <AuthPage />;
  }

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
      return <RecipeLearnPage recipeId={currentRoute.recipeId} initialServings={currentRoute.servings} />;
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

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell>
        <RouteRenderer />
      </AppShell>
    </AppProvider>
  );
};

export default App;
