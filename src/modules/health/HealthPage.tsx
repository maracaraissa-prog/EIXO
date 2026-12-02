import { useSearchParams } from 'react-router-dom';
import { PageHeader, Tabs } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { todayKey, type DateKey } from '../../lib/dates';
import { FoodDayTab } from './tabs/FoodDayTab';
import { FoodHistoryTab } from './tabs/FoodHistoryTab';
import { FoodCatalogTab } from './tabs/FoodCatalogTab';
import { WorkoutsTab } from './tabs/WorkoutsTab';
import { BodyTab } from './tabs/BodyTab';

const TABS = [
  { value: 'alimentacao', label: 'Alimentação' },
  { value: 'historico', label: 'Histórico alimentar' },
  { value: 'alimentos', label: 'Meus alimentos' },
  { value: 'treinos', label: 'Treinos' },
  { value: 'corpo', label: 'Evolução corporal' },
] as const;
type TabId = (typeof TABS)[number]['value'];

export function HealthPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('aba'))?.value ?? 'alimentacao') as TabId;
  const day = (/^\d{4}-\d{2}-\d{2}$/.test(params.get('dia') ?? '') ? params.get('dia')! : todayKey()) as DateKey;

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const openDay = (d: DateKey) => update({ aba: null, dia: d === todayKey() ? null : d });
  /** Atalhos da Visão geral: ?novo=refeicao ou ?novo=treino */
  const novo = params.get('novo');
  const clearNovo = () => update({ novo: null });

  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber('health')}`} title="Saúde" subtitle="Alimentação, treinos e evolução corporal." />
      <Tabs label="Seções de Saúde" value={tab} onChange={(v) => update({ aba: v === 'alimentacao' ? null : v })} options={[...TABS]} />
      {tab === 'alimentacao' && <FoodDayTab day={day} onDay={openDay} autoOpen={novo === 'refeicao'} onAutoOpened={clearNovo} />}
      {tab === 'historico' && <FoodHistoryTab onOpenDay={openDay} />}
      {tab === 'alimentos' && <FoodCatalogTab />}
      {tab === 'treinos' && <WorkoutsTab autoOpen={novo === 'treino'} onAutoOpened={clearNovo} />}
      {tab === 'corpo' && <BodyTab />}
    </>
  );
}
