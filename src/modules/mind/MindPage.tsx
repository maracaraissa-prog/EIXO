import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { SeasonTab } from './tabs/SeasonTab';
import { HistoryTab } from './tabs/HistoryTab';
import { GoalsTab } from './tabs/GoalsTab';
import { MonthTab } from './tabs/MonthTab';
import { AchievementsTab } from './tabs/AchievementsTab';
import { ReflectionsTab } from './tabs/ReflectionsTab';

const TABS = [
  { value: 'temporada', label: 'Minha temporada' },
  { value: 'objetivos', label: 'Objetivos' },
  { value: 'mes', label: 'Planejamento do mês' },
  { value: 'conquistas', label: 'Conquistas' },
  { value: 'reflexoes', label: 'Reflexões' },
  { value: 'temporadas', label: 'Temporadas anteriores' },
] as const;
type TabId = (typeof TABS)[number]['value'];

export function MindPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('aba'))?.value ?? 'temporada') as TabId;
  const go = (t: TabId) => setParams(t === 'temporada' ? {} : { aba: t }, { replace: true });

  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber('mind')}`} title="Mente & Vida" subtitle="A temporada que você está vivendo." />
      <Tabs label="Seções de Mente & Vida" value={tab} onChange={go} options={[...TABS]} />
      {tab === 'temporada' && <SeasonTab onHistory={() => go('temporadas')} />}
      {tab === 'objetivos' && <GoalsTab />}
      {tab === 'mes' && <MonthTab />}
      {tab === 'conquistas' && <AchievementsTab />}
      {tab === 'reflexoes' && <ReflectionsTab />}
      {tab === 'temporadas' && <HistoryTab />}
    </>
  );
}
