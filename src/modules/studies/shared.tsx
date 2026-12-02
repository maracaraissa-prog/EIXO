import { useLiveQuery } from 'dexie-react-hooks';
import { SelectField } from '../../components/ui';
import { db } from '../../db/db';
import type { Subject } from './types';

export function useSubjects(): Subject[] | undefined {
  return useLiveQuery(async () => (await db.subjects.toArray()).sort((a, b) => (a.term ?? 99) - (b.term ?? 99) || a.name.localeCompare(b.name, 'pt-BR')), []);
}

export function subjectName(subjects: Subject[] | undefined, id?: string): string | undefined {
  return id ? subjects?.find((s) => s.id === id)?.name : undefined;
}

/** Seletor de disciplina (com opção "sem disciplina"). */
export function SubjectSelect({
  value,
  onChange,
  label = 'Disciplina',
  includeAll,
  onlyActive,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  /** Mostra "Todas" em vez de "Sem disciplina" (para filtros). */
  includeAll?: boolean;
  onlyActive?: boolean;
}) {
  const subjects = useSubjects();
  const list = (subjects ?? []).filter((s) => !onlyActive || s.status !== 'done' || s.id === value);
  return (
    <SelectField label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{includeAll ? 'Todas' : 'Sem disciplina / geral'}</option>
      {list.map((s) => (
        <option key={s.id} value={s.id}>
          {s.term ? `${s.term}º · ` : ''}
          {s.name}
        </option>
      ))}
    </SelectField>
  );
}
