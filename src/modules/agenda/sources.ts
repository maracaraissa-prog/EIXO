/**
 * Reúne, para um intervalo de datas, os itens de todos os módulos.
 * Nada é copiado: a agenda apenas lê os registros originais.
 */
import { db } from '../../db/db';
import { addMonths, monthOf, monthsBetween, type DateKey } from '../../lib/dates';
import { formatMoney } from '../../lib/money';
import { invoiceDueDate, invoiceId } from '../finance/calc';
import { celebrations } from '../spirituality/liturgy';
import { occurrenceIn } from '../spirituality/repo';
import { practiceLabel } from '../spirituality/types';
import { eventOccurrences, novenaPlannedDates, weekdayDates } from './expand';
import type { AgendaItem } from './types';

export async function collectAgenda(from: DateKey, to: DateKey, today: DateKey): Promise<AgendaItem[]> {
  const items: AgendaItem[] = [];

  // Eventos da própria agenda
  for (const e of await db.events.toArray()) {
    for (const d of eventOccurrences(e, from, to)) {
      items.push({ key: `ev:${e.id}:${d}`, date: d, time: e.startTime, endTime: e.endTime, title: e.title, detail: e.location, source: 'agenda', event: e });
    }
  }

  // Compromissos pessoais (Mente & Vida)
  for (const c of await db.commitments.where('date').between(from, to, true, true).toArray()) {
    items.push({ key: `cm:${c.id}`, date: c.date, time: c.time, title: c.title, detail: c.notes, source: 'pessoal', link: '/mente?aba=mes', done: c.done });
  }

  // Contas a pagar e receber (fora do cartão)
  for (const t of await db.finTransactions.where('date').between(from, to, true, true).toArray()) {
    if (t.cardId || t.status === 'paid') continue;
    items.push({
      key: `tx:${t.id}`,
      date: t.date,
      title: `${t.type === 'income' ? 'Receber' : 'Pagar'}: ${t.description}`,
      detail: formatMoney(t.amount),
      source: 'financas',
      link: `/financas?aba=contas&mes=${t.month}`,
    });
  }

  // Faturas de cartão que vencem no período
  const cards = await db.finCards.toArray();
  if (cards.length) {
    const paid = new Set((await db.finInvoices.toArray()).map((i) => i.id));
    for (const m of monthsBetween(addMonths(monthOf(from), -1), addMonths(monthOf(to), 1))) {
      const txs = await db.finTransactions.where('month').equals(m).toArray();
      for (const card of cards) {
        const due = invoiceDueDate(m, card);
        if (due < from || due > to || paid.has(invoiceId(card.id, m))) continue;
        const total = txs.filter((t) => t.cardId === card.id).reduce((a, t) => a + (t.type === 'expense' ? t.amount : -t.amount), 0);
        if (total > 0) items.push({ key: `inv:${card.id}:${m}`, date: due, title: `Fatura ${card.name}`, detail: formatMoney(total), source: 'financas', link: `/financas?aba=cartoes&mes=${m}` });
      }
    }
  }

  // Provas, trabalhos e revisões
  const subjects = await db.subjects.toArray();
  const subjName = (id?: string) => subjects.find((s) => s.id === id)?.name;
  for (const a of await db.assessments.where('date').between(from, to, true, true).toArray()) {
    items.push({ key: `as:${a.id}`, date: a.date, time: a.time, title: a.title, detail: subjName(a.subjectId), source: 'estudos', link: '/estudos?aba=avaliacoes', done: a.status === 'done' });
  }
  for (const r of await db.reviews.where('dueDate').between(from, to, true, true).toArray()) {
    items.push({ key: `rv:${r.id}`, date: r.dueDate, title: `Revisar: ${r.topic}`, detail: subjName(r.subjectId), source: 'estudos', link: '/estudos?aba=revisoes', done: r.done });
  }

  // Aulas (cronograma semanal das disciplinas em curso)
  for (const s of subjects.filter((x) => x.status === 'active')) {
    for (const slot of s.schedule) {
      for (const d of weekdayDates(slot.weekday, from, to)) {
        items.push({ key: `cl:${s.id}:${slot.weekday}:${slot.start}:${d}`, date: d, time: slot.start, endTime: slot.end, title: s.name, detail: slot.room, source: 'aulas', link: '/estudos?aba=disciplinas' });
      }
    }
  }

  // Treinos
  for (const w of await db.healthWorkouts.where('date').between(from, to, true, true).toArray()) {
    items.push({ key: `wk:${w.id}`, date: w.date, title: w.type, detail: w.durationMin ? `${w.durationMin} min` : undefined, source: 'treinos', link: '/saude?aba=treinos', done: true });
  }

  // Novenas: dias rezados e dias previstos
  for (const n of await db.novenas.toArray()) {
    for (const d of n.done) {
      if (d.date >= from && d.date <= to) items.push({ key: `nv:${n.id}:${d.day}`, date: d.date, title: `${n.title} — dia ${d.day}`, source: 'novenas', link: '/espiritualidade?aba=novenas', done: true });
    }
    if (n.status === 'active') {
      for (const p of novenaPlannedDates(n, from, to, today)) {
        items.push({ key: `nvp:${n.id}:${p.day}`, date: p.date, title: `${n.title} — dia ${p.day}`, source: 'novenas', link: '/espiritualidade?aba=novenas' });
      }
    }
  }

  // Práticas espirituais registradas (missa, terço…)
  for (const p of await db.practices.where('date').between(from, to, true, true).toArray()) {
    items.push({ key: `pr:${p.id}`, date: p.date, time: p.time, title: practiceLabel(p.kind), source: 'novenas', link: '/espiritualidade?aba=praticas', done: true });
  }

  // Calendário litúrgico e datas religiosas pessoais
  const personal = await db.religiousDates.toArray();
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const c of celebrations(y)) if (c.date >= from && c.date <= to) items.push({ key: `lt:${c.date}:${c.title}`, date: c.date, title: c.title, source: 'liturgia', link: '/espiritualidade?aba=calendario' });
    for (const r of personal) {
      const d = occurrenceIn(r, y);
      if (d && d >= from && d <= to) items.push({ key: `rd:${r.id}:${y}`, date: d, title: r.title, source: 'liturgia', link: '/espiritualidade?aba=calendario' });
    }
  }

  // Projetos: prazos e tarefas
  for (const p of await db.projects.toArray()) {
    if (p.deadline && p.deadline >= from && p.deadline <= to && p.status !== 'cancelado') {
      items.push({ key: `pj:${p.id}`, date: p.deadline, title: `Prazo: ${p.name}`, source: 'projetos', link: `/projetos?projeto=${p.id}`, done: p.status === 'concluido' });
    }
  }
  const projects = new Map((await db.projects.toArray()).map((p) => [p.id, p]));
  for (const t of await db.projectTasks.where('dueDate').between(from, to, true, true).toArray()) {
    items.push({ key: `tk:${t.id}`, date: t.dueDate!, title: t.title, detail: projects.get(t.projectId)?.name, source: 'projetos', link: `/projetos?projeto=${t.projectId}`, done: t.done });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '99').localeCompare(b.time ?? '99') || a.title.localeCompare(b.title, 'pt-BR'));
}
