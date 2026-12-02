import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { Layout } from './Layout';
import { GlobalErrors } from './GlobalErrors';
import { UpdatePrompt } from './UpdatePrompt';
import { FeedbackProvider, EmptyState, Button } from '../components/ui';
import { OverviewPage } from '../modules/overview/OverviewPage';
import styles from './ErrorScreen.module.css';

/**
 * Cada área é carregada só quando aberta (o app abre mais rápido,
 * principalmente no celular). Depois de instalado, tudo fica guardado
 * no aparelho e funciona offline.
 */
const page = <T extends Record<string, ComponentType>>(load: () => Promise<T>, name: keyof T) =>
  lazy(async () => ({ default: (await load())[name] }));

const FinancePage = page(() => import('../modules/finance/FinancePage'), 'FinancePage');
const HealthPage = page(() => import('../modules/health/HealthPage'), 'HealthPage');
const MindPage = page(() => import('../modules/mind/MindPage'), 'MindPage');
const StudiesPage = page(() => import('../modules/studies/StudiesPage'), 'StudiesPage');
const JournalPage = page(() => import('../modules/journal/JournalPage'), 'JournalPage');
const MemoriesPage = page(() => import('../modules/memories/MemoriesPage'), 'MemoriesPage');
const SpiritualityPage = page(() => import('../modules/spirituality/SpiritualityPage'), 'SpiritualityPage');
const AgendaPage = page(() => import('../modules/agenda/AgendaPage'), 'AgendaPage');
const ProjectsPage = page(() => import('../modules/projects/ProjectsPage'), 'ProjectsPage');
const LibraryPage = page(() => import('../modules/library/LibraryPage'), 'LibraryPage');
const SettingsPage = page(() => import('../modules/settings/SettingsPage'), 'SettingsPage');
const StyleGuidePage = page(() => import('../modules/settings/StyleGuidePage'), 'StyleGuidePage');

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

const Loading = () => (
  <div className={styles.screen} style={{ minHeight: '40vh' }} aria-busy="true">
    <span className={styles.loading}>EIXO</span>
  </div>
);

const lazyEl = (C: ComponentType) => (
  <Suspense fallback={<Loading />}>
    <C />
  </Suspense>
);

export function App() {
  return (
    <FeedbackProvider>
      <GlobalErrors />
      <UpdatePrompt />
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<OverviewPage />} />
            <Route path="/financas" element={lazyEl(FinancePage)} />
            <Route path="/saude" element={lazyEl(HealthPage)} />
            <Route path="/mente" element={lazyEl(MindPage)} />
            <Route path="/estudos" element={lazyEl(StudiesPage)} />
            <Route path="/diario" element={lazyEl(JournalPage)} />
            <Route path="/memorias" element={lazyEl(MemoriesPage)} />
            <Route path="/espiritualidade" element={lazyEl(SpiritualityPage)} />
            <Route path="/agenda" element={lazyEl(AgendaPage)} />
            <Route path="/projetos" element={lazyEl(ProjectsPage)} />
            <Route path="/biblioteca" element={lazyEl(LibraryPage)} />
            <Route path="/configuracoes" element={lazyEl(SettingsPage)} />
            <Route path="/estilo" element={lazyEl(StyleGuidePage)} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </FeedbackProvider>
  );
}
