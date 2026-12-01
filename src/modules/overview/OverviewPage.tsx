import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SECTIONS, sectionNumber } from '../../app/sections';
import { Card, Icon } from '../../components/ui';
import styles from './OverviewPage.module.css';

function greeting(hour: number): string {
  if (hour < 5) return 'Boa noite';
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function OverviewPage() {
  const now = new Date();
  const weekday = format(now, 'EEEE', { locale: ptBR });
  const dateLine = format(now, "d 'de' MMMM 'de' yyyy", { locale: ptBR });

  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <p className="eyebrow">{weekday}</p>
        <h1 className={styles.greeting}>{greeting(now.getHours())}.</h1>
        <p className={styles.date}>{dateLine}</p>
      </header>

      <Card tone="rose" className={styles.notice}>
        <p className={styles.noticeTitle}>O EIXO está sendo construído.</p>
        <p className={styles.noticeText}>
          Este painel vai reunir sua agenda, finanças, alimentação, treinos, estudos e lembretes assim que cada
          módulo ficar pronto. Por enquanto, explore a estrutura pelas áreas abaixo.
        </p>
      </Card>

      <section aria-labelledby="areas-title">
        <h2 id="areas-title" className={styles.sectionTitle}>
          Áreas
        </h2>
        <ol className={styles.areas}>
          {SECTIONS.filter((s) => s.id !== 'overview').map((s) => (
            <li key={s.id}>
              <Link to={s.path} className={styles.area}>
                <span className={styles.areaNum}>{sectionNumber(s.id)}</span>
                <span className={styles.areaText}>
                  <span className={styles.areaLabel}>{s.label}</span>
                  <span className={styles.areaTag}>{s.tagline}</span>
                </span>
                <Icon name="chevronRight" size={16} className={styles.areaArrow} />
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
