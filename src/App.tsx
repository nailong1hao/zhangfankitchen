import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppShell } from './components/AppShell';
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

const RouteRenderer: React.FC = () => {
  const { currentRoute } = useApp();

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
