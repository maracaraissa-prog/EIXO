import { db } from '../../db/db';
import { addDays, dayDiff, type DateKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { collectAgenda } from '../agenda/sources';
import { novenaProgress } from '../spirituality/liturgy';

export interface Reminder {
  key: string;
  tone: 'danger' | 'warn' | 'rose';
  text: string;
  link: string;
}

/** Lembretes importantes, a partir dos registros de todos os módulos. */
export async function collectReminders(today: DateKey): Promise<Reminder[]> {
  const out: Reminder[] = [];

  // Contas vencidas
  const overdue = await db.finTransactions.where('status').equals('pending').filter((t) => !t.cardId && t.type === 'expense' && t.date < today).toArray();
  if (overdue.length) {
    out.push({
      key: 'overdue',
      tone: 'danger',
      text: `${overdue.length} ${overdue.length === 1 ? 'conta vencida' : 'contas vencidas'} sem pagamento registrado (${formatMoney(overdue.reduce((a, t) => a + t.amount, 0))})`,
      link: '/financas?aba=contas',
    });
  }

  // Próximos 3 dias: contas, faturas, provas, compromissos
  const soon = (await collectAgenda(today, addDays(today, 3), today)).filter((i) => !i.done);
  for (const i of soon) {
    const d = dayDiff(i.date, today);
    const when = d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`;
    if (i.source === 'financas') out.push({ key: i.key, tone: d === 0 ? 'warn' : 'rose', text: `${i.title} vence ${when}${i.detail ? ` · ${i.detail}` : ''}`, link: i.link ?? '/financas' });
    if (i.source === 'estudos' && !i.title.startsWith('Revisar')) out.push({ key: i.key, tone: d === 0 ? 'warn' : 'rose', text: `${i.title} ${when}`, link: i.link ?? '/estudos' });
    if (i.source === 'pessoal' && d === 0) out.push({ key: i.key, tone: 'rose', text: `Hoje${i.time ? ` às ${i.time}` : ''}: ${i.title}`, link: i.link ?? '/agenda' });
    if (i.source === 'projetos' && i.title.startsWith('Prazo')) out.push({ key: i.key, tone: 'rose', text: `${i.title} ${when}`, link: i.link ?? '/projetos' });
  }

  // Revisões pendentes
  const reviews = await db.reviews.filter((r) => !r.done && r.dueDate <= today).count();
  if (reviews) out.push({ key: 'reviews', tone: 'rose', text: `${reviews} ${reviews === 1 ? 'revisão de estudo' : 'revisões de estudo'} para hoje`, link: '/estudos?aba=revisoes' });

  // Novenas ainda não rezadas hoje
  for (const n of await db.novenas.where('status').equals('active').toArray()) {
    const p = novenaProgress(n, today);
    if (!p.prayedToday && p.nextDay && n.startDate <= today) out.push({ key: `nov:${n.id}`, tone: 'rose', text: `${n.title}: dia ${p.nextDay} ainda não rezado`, link: '/espiritualidade?aba=novenas' });
  }

  const order = { danger: 0, warn: 1, rose: 2 };
  return out.sort((a, b) => order[a.tone] - order[b.tone]);
}
