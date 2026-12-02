import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { Layout } from './Layout';
import { GlobalErrors } from './GlobalErrors';
import { FeedbackProvider, EmptyState, Button } from '../components/ui';
import { OverviewPage } from '../modules/overview/OverviewPage';
import { FinancePage } from '../modules/finance/FinancePage';
import { HealthPage } from '../modules/health/HealthPage';
import { MindPage } from '../modules/mind/MindPage';
import { JournalPage } from '../modules/journal/JournalPage';
import { MemoriesPage } from '../modules/memories/MemoriesPage';
import { SpiritualityPage } from '../modules/spirituality/SpiritualityPage';
import { StudiesPage } from '../modules/studies/StudiesPage';
import { AgendaPage } from '../modules/agenda/AgendaPage';
import { ProjectsPage } from '../modules/projects/ProjectsPage';
import { LibraryPage } from '../modules/library/LibraryPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { StyleGuidePage } from '../modules/settings/StyleGuidePage';

function NotFound() {
  const navigate = useNavigate();
  return (
    <EmptyState
      title="Página não encontrada"
      text="Este endereço não existe no EIXO."
      action={<Button onClick={() => navigate('/')}>Voltar à visão geral</Button>}
    />
  );
}

export function App() {
  return (
    <FeedbackProvider>
      <GlobalErrors />
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<OverviewPage />} />
            <Route path="/financas" element={<FinancePage />} />
            <Route path="/saude" element={<HealthPage />} />
            <Route path="/mente" element={<MindPage />} />
            <Route path="/diario" element={<JournalPage />} />
            <Route path="/memorias" element={<MemoriesPage />} />
            <Route path="/espiritualidade" element={<SpiritualityPage />} />
            <Route path="/estudos" element={<StudiesPage />} />
            <Route path="/agenda" element={<AgendaPage />} />
            <Route path="/projetos" element={<ProjectsPage />} />
            <Route path="/biblioteca" element={<LibraryPage />} />
            <Route path="/configuracoes" element={<SettingsPage />} />
            <Route path="/estilo" element={<StyleGuidePage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FeedbackProvider>
  );
}
