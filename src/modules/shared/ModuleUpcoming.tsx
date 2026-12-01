import { sectionById, sectionNumber, type SectionId } from '../../app/sections';
import { Card, PageHeader } from '../../components/ui';
import styles from './ModuleUpcoming.module.css';

/**
 * Página temporária e honesta de um módulo ainda não desenvolvido:
 * mostra o que será construído e em qual etapa. Será substituída pela
 * página real do módulo — nada aqui finge funcionar.
 */
export function ModuleUpcoming({ id }: { id: SectionId }) {
  const s = sectionById(id);
  return (
    <>
      <PageHeader eyebrow={`Área ${sectionNumber(id)}`} title={s.label} subtitle={s.tagline} />
      <Card tone="flat">
        <p className="eyebrow">Em construção · Etapa {s.stage}</p>
        <p className={styles.lead}>O que esta área vai oferecer:</p>
        <ul className={styles.list}>
          {s.planned.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </Card>
    </>
  );
}
