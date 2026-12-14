import { HashRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { TabBar } from './components/TabBar';
import { UpdateToast } from './components/UpdateToast';
import { Home } from './screens/Home';
import { QuizBuilder } from './screens/QuizBuilder';
import { QuizSession } from './screens/QuizSession';
import { Results } from './screens/Results';
import { ReviewStart } from './screens/ReviewStart';
import { Stats } from './screens/Stats';
import { Import } from './screens/Import';
import { Settings } from './screens/Settings';

function TabLayout() {
  return (
    <div className="app with-tabs">
      <main>
        <Outlet />
      </main>
      <TabBar />
    </div>
  );
}

function FullLayout() {
  return (
    <div className="app">
      <main>
        <Outlet />
      </main>
    </div>
  );
}

/** Root component with routes. Quiz screens are full-screen without the tab bar. */
export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<TabLayout />}>
          <Route index element={<Home />} />
          <Route path="stats" element={<Stats />} />
          <Route path="import" element={<Import />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route element={<FullLayout />}>
          <Route path="quiz/new" element={<QuizBuilder />} />
          <Route path="review" element={<ReviewStart />} />
          <Route path="session/:id" element={<QuizSession />} />
          <Route path="results/:id" element={<Results />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <UpdateToast />
    </HashRouter>
  );
}
