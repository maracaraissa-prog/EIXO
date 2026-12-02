import type { DateKey } from '../../lib/dates';

/** Marcação diária de um hábito da temporada atual. id = `${date}:${habit}` */
export interface HabitCheck {
  id: string;
  date: DateKey;
  habit: string;
}

export type WidgetId =
  | 'lembretes'
  | 'agenda'
  | 'prioridades'
  | 'financas'
  | 'alimentacao'
  | 'treinos'
  | 'estudos'
  | 'habitos'
  | 'espiritualidade'
  | 'acesso';

export const WIDGETS: { id: WidgetId; label: string; hint: string }[] = [
  { id: 'lembretes', label: 'Lembretes importantes', hint: 'Contas vencidas, provas próximas, revisões, novenas, backup' },
  { id: 'agenda', label: 'Próximos compromissos', hint: 'Hoje e os próximos dias, de todos os módulos' },
  { id: 'prioridades', label: 'Objetivos e prioridades do mês', hint: 'Intenção do mês, prioridades e objetivos de curto prazo' },
  { id: 'habitos', label: 'Hábitos do dia', hint: 'Hábitos da sua temporada atual, com marcação diária' },
  { id: 'financas', label: 'Resumo financeiro', hint: 'Receitas, despesas e saldo do mês' },
  { id: 'alimentacao', label: 'Alimentação de hoje', hint: 'Calorias consumidas e restantes' },
  { id: 'treinos', label: 'Treinos', hint: 'Treinos da semana e sequência' },
  { id: 'estudos', label: 'Estudos', hint: 'Horas da semana e próxima avaliação' },
  { id: 'espiritualidade', label: 'Vida de oração', hint: 'Terço do dia e novenas em andamento' },
  { id: 'acesso', label: 'Acesso rápido', hint: 'Atalhos para registrar sem navegar' },
];

export interface WidgetPref {
  id: WidgetId;
  visible: boolean;
}

export const OVERVIEW_KEY = 'overview.widgets';

export const DEFAULT_WIDGETS: WidgetPref[] = WIDGETS.map((w) => ({ id: w.id, visible: true }));

/** Junta a preferência salva com novos painéis que possam surgir em versões futuras. */
export function mergeWidgetPrefs(saved: WidgetPref[] | null | undefined): WidgetPref[] {
  const valid = (saved ?? []).filter((p) => WIDGETS.some((w) => w.id === p.id));
  const missing = WIDGETS.filter((w) => !valid.some((p) => p.id === w.id)).map((w) => ({ id: w.id, visible: true }));
  return [...valid, ...missing];
}
