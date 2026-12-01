import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Grid, PageHeader, Tabs, useToast } from '../../components/ui';
import { sectionNumber } from '../../app/sections';
import { db } from '../../db/db';
import { dayLong, dayMonthShort, todayKey } from '../../lib/dates';
import { mysteriesOf, seasonOf } from './liturgy';
import { savePractice } from './repo';
import { MYSTERIES } from './types';
import { NovenaCard, NovenaDetail, NovenasTab } from './Novenas';
import { PracticeForm, PracticesTab } from './Practices';
import { GratitudeInput, GratitudeTab, IntentionsTab, PrayersTab } from './Prayers';
import { CalendarTab, SpiritualJournalTab, useReligiousYear } from './CalendarJournal';
import styles from './spirit.module.css';

const TABS = [
  { value: 'hoje', label: 'Hoje' },
  { value: 'novenas', label: 'Novenas' },
  { value: 'praticas', label: 'Terços & orações' },
  { value: 'oracoes', label: 'Orações' },
  { value: 'intencoes', label: 'Intenções' },
  { value: 'gratidao', label: 'Agradecimentos' },
  { value: 'diario', label: 'Diário espiritual' },
  { value: 'calendario', label: 'Calendário' },
] as const;
type TabId = (typeof TABS)[number]['value'];

export function SpiritualityPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find((t) => t.value === params.get('aba'))?.value ?? 'hoje') as TabId;
  const go = (t: TabId) => setParams(t === 'hoje' ? {} : { aba: t }, { replace: true });

  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber('spirituality')}`} title="Espiritualidade" subtitle="Oração, gratidão e caminhada de fé." />
      <Tabs label="Seções de Espiritualidade" value={tab} onChange={go} options={[...TABS]} />
      {tab === 'hoje' && <TodayTab go={go} />}
      {tab === 'novenas' && <NovenasTab />}
      {tab === 'praticas' && <PracticesTab />}
      {tab === 'oracoes' && <PrayersTab />}
      {tab === 'intencoes' && <IntentionsTab />}
      {tab === 'gratidao' && <GratitudeTab />}
      {tab === 'diario' && <SpiritualJournalTab />}
      {tab === 'calendario' && <CalendarTab />}
    </>
  );
}

function TodayTab({ go }: { go: (t: TabId) => void }) {
  const today = todayKey();
  const year = Number(today.slice(0, 4));
  const season = seasonOf(today);
  const mysteries = mysteriesOf(today);
  const toast = useToast();
  const novenas = useLiveQuery(() => db.novenas.where('status').equals('active').toArray(), []);
  const todayPractices = useLiveQuery(() => db.practices.where('date').equals(today).toArray(), [today]);
  const openIntentions = useLiveQuery(() => db.intentions.where('status').equals('open').toArray(), []);
  const thisYear = useReligiousYear(year);
  const nextYear = useReligiousYear(year + 1);
  const [practiceForm, setPracticeForm] = useState(false);
  const [novenaDetail, setNovenaDetail] = useState<string | null>(null);

  if (!novenas || !todayPractices || !openIntentions || !thisYear || !nextYear) return null;
  const celebrationToday = thisYear.filter((c) => c.date === today);
  const upcoming = [...thisYear, ...nextYear].filter((c) => c.date > today).slice(0, 5);
  const rosaryToday = todayPractices.some((p) => p.kind === 'terco');

  const rosary = async () => {
    await savePractice({ kind: 'terco', date: today, time: new Date().toTimeString().slice(0, 5), mysteries });
    toast('Terço registrado. Que Nossa Senhora interceda por você.', 'ok');
  };

  return (
    <div className={styles.stack}>
      <section className={styles.todayHero}>
        <p className="eyebrow">{dayLong(today)}</p>
        <p className={styles.seasonLine}>
          <span className={`${styles.colorDot} ${styles[`c_${season.color}`]}`} aria-hidden="true" />
          {season.name}
        </p>
        {celebrationToday.map((c) => (
          <p key={c.title} className={styles.celebration}>
            {c.title}
          </p>
        ))}
      </section>

      <Grid min={300}>
        <Card title="Santo Terço" eyebrow="Mistérios do dia">
          <p className={styles.reading}>{MYSTERIES.find((m) => m.id === mysteries)?.label}</p>
          <div className={styles.btnRow}>
            {rosaryToday ? (
              <span className={styles.muted}>Terço de hoje registrado ✓</span>
            ) : (
              <Button variant="primary" onClick={rosary}>
                Rezei o terço
              </Button>
            )}
            <Button variant="quiet" onClick={() => setPracticeForm(true)}>
              Registrar outra prática
            </Button>
          </div>
          {todayPractices.length > 0 && <p className={styles.muted}>Hoje: {todayPractices.length} {todayPractices.length === 1 ? 'registro' : 'registros'} de oração.</p>}
        </Card>

        <Card title="Gratidão" eyebrow="Hoje">
          <GratitudeInput compact />
        </Card>
      </Grid>

      {novenas.length > 0 && (
        <section className={styles.stack}>
          <h2 className={styles.h2}>Novenas em andamento</h2>
          <div className={styles.grid}>
            {novenas.map((n) => (
              <NovenaCard key={n.id} novena={n} onOpen={() => setNovenaDetail(n.id)} />
            ))}
          </div>
        </section>
      )}

      <Grid min={300}>
        <Card title="Próximas datas" action={<Button size="sm" variant="quiet" onClick={() => go('calendario')}>Calendário</Button>}>
          <ul className={styles.simpleList}>
            {upcoming.map((c, i) => (
              <li key={`${c.date}-${i}`}>
                <span>{c.title}</span>
                <span className={styles.muted}>{dayMonthShort(c.date)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Rezando por" action={<Button size="sm" variant="quiet" onClick={() => go('intencoes')}>Intenções</Button>}>
          {openIntentions.length ? (
            <ul className={styles.simpleList}>
              {openIntentions.slice(0, 6).map((i) => (
                <li key={i.id}>
                  <span>{i.forWhom}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>Nenhuma intenção registrada.</p>
          )}
        </Card>
      </Grid>

      {novenas.length === 0 && (
        <p className={styles.muted}>
          Nenhuma novena em andamento.{' '}
          <button type="button" className={styles.linkBtn} onClick={() => go('novenas')}>
            Começar uma novena
          </button>
        </p>
      )}

      <PracticeForm state={{ open: practiceForm, p: null, kind: 'oracao' }} onClose={() => setPracticeForm(false)} />
      <NovenaDetail id={novenaDetail} onClose={() => setNovenaDetail(null)} onEdit={() => go('novenas')} />
    </div>
  );
}
