import { useEffect, useState } from 'react';
import { Shell, PAGES, type Page } from './components/Shell';
import { HomePage } from './pages/Home';
import { PanelPage } from './pages/Panel';
import { RegisterPage } from './pages/Register';
import { EvidencePage } from './pages/Evidence';
import { McpPage } from './pages/Mcp';
import { RovoPage } from './pages/Rovo';
import { ValidatorPage } from './pages/Validator';
import { HowPage } from './pages/How';
import { UseCasesPage } from './pages/UseCases';
import { StackPage } from './pages/Stack';
import { LivePage } from './pages/Live';
import { AchievementsPage } from './pages/Achievements';

const VALID = new Set(PAGES.flatMap((g) => g.items.map((i) => i.id)));
const fromHash = (): Page => {
  const h = location.hash.replace('#', '') as Page;
  return VALID.has(h) ? h : 'home';
};

export default function App() {
  const [page, setPage] = useState<Page>(fromHash);
  useEffect(() => {
    const on = () => setPage(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = (p: Page) => {
    if (p !== page) { location.hash = p; window.scrollTo({ top: 0 }); }
    setPage(p);
  };
  return (
    <Shell page={page} go={go}>
      <div key={page} className="animate-fadeUp">
        {page === 'home' && <HomePage go={go} />}
        {page === 'panel' && <PanelPage />}
        {page === 'register' && <RegisterPage />}
        {page === 'evidence' && <EvidencePage />}
        {page === 'live' && <LivePage />}
        {page === 'achievements' && <AchievementsPage />}
        {page === 'mcp' && <McpPage />}
        {page === 'rovo' && <RovoPage go={go} />}
        {page === 'validator' && <ValidatorPage />}
        {page === 'how' && <HowPage />}
        {page === 'usecases' && <UseCasesPage go={go} />}
        {page === 'stack' && <StackPage />}
      </div>
    </Shell>
  );
}
