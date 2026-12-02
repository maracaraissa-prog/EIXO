import Dexie, { type EntityTable } from 'dexie';
import type { PhotoRow, SettingRow } from './types';
import type {
  FinAsset,
  FinBudget,
  FinCard,
  FinCategory,
  FinGoal,
  FinGoalEntry,
  FinInvoice,
  FinRecurrence,
  FinSnapshot,
  FinTransaction,
} from '../modules/finance/types';
import type { BodyRecord, CalorieGoal, Food, MealEntry, Workout } from '../modules/health/types';
import type { Achievement, Commitment, LifeGoal, MonthPlan, Reflection, Season } from '../modules/mind/types';
import type { JournalPost } from '../modules/journal/types';
import type { Album } from '../modules/memories/types';
import type { Gratitude, Intention, Novena, Practice, Prayer, ReligiousDate, SpiritualEntry } from '../modules/spirituality/types';
import type { Assessment, Course, Material, Review, StudyNote, StudySession, Subject } from '../modules/studies/types';
import type { AgendaEvent } from '../modules/agenda/types';
import type { Project, ProjectLog, ProjectStage, ProjectTask } from '../modules/projects/types';
import type { LibraryItem } from '../modules/library/types';
import type { HabitCheck } from '../modules/overview/types';

/**
 * Banco de dados local do EIXO (IndexedDB, via Dexie).
 *
 * REGRA DE OURO PARA ATUALIZAÇÕES SEM PERDA DE DADOS:
 * nunca altere uma versão já publicada. Para mudar a estrutura, acrescente
 * uma nova chamada `this.version(N + 1)` com as tabelas alteradas e, se
 * preciso, um `.upgrade()` que converte os registros existentes.
 * O Dexie aplica as versões em ordem, dentro de uma transação: se algo
 * falhar, nada é alterado e os dados antigos permanecem intactos.
 *
 * Toda tabela nova entra automaticamente no backup (que percorre todas
 * as tabelas). Basta registrar um nome amigável em TABLE_LABELS.
 */
export class EixoDB extends Dexie {
  settings!: EntityTable<SettingRow, 'key'>;
  photos!: EntityTable<PhotoRow, 'id'>;

  finCategories!: EntityTable<FinCategory, 'id'>;
  finTransactions!: EntityTable<FinTransaction, 'id'>;
  finRecurrences!: EntityTable<FinRecurrence, 'id'>;
  finCards!: EntityTable<FinCard, 'id'>;
  finInvoices!: EntityTable<FinInvoice, 'id'>;
  finBudgets!: EntityTable<FinBudget, 'id'>;
  finAssets!: EntityTable<FinAsset, 'id'>;
  finSnapshots!: EntityTable<FinSnapshot, 'id'>;
  finGoals!: EntityTable<FinGoal, 'id'>;
  finGoalEntries!: EntityTable<FinGoalEntry, 'id'>;

  healthFoods!: EntityTable<Food, 'id'>;
  healthMeals!: EntityTable<MealEntry, 'id'>;
  healthGoals!: EntityTable<CalorieGoal, 'id'>;
  healthWorkouts!: EntityTable<Workout, 'id'>;
  healthBody!: EntityTable<BodyRecord, 'id'>;

  seasons!: EntityTable<Season, 'id'>;
  lifeGoals!: EntityTable<LifeGoal, 'id'>;
  monthPlans!: EntityTable<MonthPlan, 'id'>;
  commitments!: EntityTable<Commitment, 'id'>;
  achievements!: EntityTable<Achievement, 'id'>;
  reflections!: EntityTable<Reflection, 'id'>;

  journalPosts!: EntityTable<JournalPost, 'id'>;
  albums!: EntityTable<Album, 'id'>;

  prayers!: EntityTable<Prayer, 'id'>;
  novenas!: EntityTable<Novena, 'id'>;
  practices!: EntityTable<Practice, 'id'>;
  intentions!: EntityTable<Intention, 'id'>;
  gratitude!: EntityTable<Gratitude, 'id'>;
  spiritualJournal!: EntityTable<SpiritualEntry, 'id'>;
  religiousDates!: EntityTable<ReligiousDate, 'id'>;

  courses!: EntityTable<Course, 'id'>;
  subjects!: EntityTable<Subject, 'id'>;
  studySessions!: EntityTable<StudySession, 'id'>;
  assessments!: EntityTable<Assessment, 'id'>;
  reviews!: EntityTable<Review, 'id'>;
  studyNotes!: EntityTable<StudyNote, 'id'>;
  materials!: EntityTable<Material, 'id'>;

  events!: EntityTable<AgendaEvent, 'id'>;
  projects!: EntityTable<Project, 'id'>;
  projectStages!: EntityTable<ProjectStage, 'id'>;
  projectTasks!: EntityTable<ProjectTask, 'id'>;
  projectLogs!: EntityTable<ProjectLog, 'id'>;
  libraryItems!: EntityTable<LibraryItem, 'id'>;

  habitChecks!: EntityTable<HabitCheck, 'id'>;

  constructor(name = 'eixo') {
    super(name);

    this.version(1).stores({
      settings: '&key',
      photos: 'id, [ownerType+ownerId], ownerType, createdAt',
    });

    // Versão 2 — Finanças
    this.version(2).stores({
      finCategories: 'id, kind',
      finTransactions:
        'id, month, date, status, type, categoryId, cardId, [cardId+month], recurrenceId, [recurrenceId+recurrenceMonth], installmentGroup',
      finRecurrences: 'id',
      finCards: 'id',
      finInvoices: 'id, cardId, month',
      finBudgets: 'id, month, categoryId',
      finAssets: 'id, kind',
      finSnapshots: 'id, assetId, date, [assetId+date]',
      finGoals: 'id',
      finGoalEntries: 'id, goalId, date',
    });

    // Versão 3 — Saúde
    this.version(3).stores({
      healthFoods: 'id, name',
      healthMeals: 'id, date, [date+meal], foodId',
      healthGoals: 'id, from',
      healthWorkouts: 'id, date, type',
      healthBody: 'id, date',
    });

    // Versão 4 — Mente & Vida
    this.version(4).stores({
      seasons: 'id, status, startDate',
      lifeGoals: 'id, horizon, status, seasonId',
      monthPlans: 'id',
      commitments: 'id, date',
      achievements: 'id, date, seasonId',
      reflections: 'id, date, kind, seasonId',
    });

    // Versão 5 — Diário e Memórias
    this.version(5).stores({
      journalPosts: 'id, date, createdAt, category, *tags',
      albums: 'id, date',
    });

    // Versão 6 — Espiritualidade
    this.version(6).stores({
      prayers: 'id, title',
      novenas: 'id, status, startDate',
      practices: 'id, date, kind',
      intentions: 'id, status',
      gratitude: 'id, date',
      spiritualJournal: 'id, date',
      religiousDates: 'id, date',
    });

    // Versão 7 — Estudos
    this.version(7).stores({
      courses: 'id, status',
      subjects: 'id, courseId, term, status',
      studySessions: 'id, date, subjectId',
      assessments: 'id, date, subjectId, status',
      reviews: 'id, dueDate, subjectId',
      studyNotes: 'id, subjectId, updatedAt',
      materials: 'id, subjectId',
    });

    // Versão 8 — Agenda, Projetos e Biblioteca
    this.version(8).stores({
      events: 'id, date, kind',
      projects: 'id, status, area',
      projectStages: 'id, projectId',
      projectTasks: 'id, projectId, stageId, dueDate',
      projectLogs: 'id, projectId, date',
      libraryItems: 'id, kind, status, *tags',
    });

    // Versão 9 — Hábitos do dia (Visão geral)
    this.version(9).stores({
      habitChecks: 'id, date, habit',
    });
  }
}

/** Versão atual da estrutura do banco. Sempre igual à última `this.version(N)` acima. */
export const SCHEMA_VERSION = 9;

/**
 * Tabelas que guardam arquivos (Blob). Todo arquivo do EIXO vive aqui —
 * os demais registros apenas apontam para o id da foto. Isso permite o
 * backup leve (.json, sem fotos) e o completo (.zip, com fotos).
 */
export const BLOB_TABLES = new Set(['photos']);

export const db = new EixoDB();

/** Nomes amigáveis das tabelas, usados no resumo de backup. */
export const TABLE_LABELS: Record<string, string> = {
  settings: 'Preferências',
  photos: 'Fotografias',
  finCategories: 'Finanças · categorias',
  finTransactions: 'Finanças · lançamentos',
  finRecurrences: 'Finanças · recorrências',
  finCards: 'Finanças · cartões',
  finInvoices: 'Finanças · faturas pagas',
  finBudgets: 'Finanças · orçamentos',
  finAssets: 'Finanças · patrimônio',
  finSnapshots: 'Finanças · registros de saldo',
  finGoals: 'Finanças · metas',
  finGoalEntries: 'Finanças · valores guardados',
  healthFoods: 'Saúde · alimentos',
  healthMeals: 'Saúde · refeições',
  healthGoals: 'Saúde · metas de calorias',
  healthWorkouts: 'Saúde · treinos',
  healthBody: 'Saúde · evolução corporal',
  seasons: 'Mente & Vida · temporadas',
  lifeGoals: 'Mente & Vida · objetivos',
  monthPlans: 'Mente & Vida · planejamentos mensais',
  commitments: 'Mente & Vida · compromissos',
  achievements: 'Mente & Vida · conquistas',
  reflections: 'Mente & Vida · reflexões',
  journalPosts: 'Diário · publicações',
  albums: 'Memórias · álbuns',
  prayers: 'Espiritualidade · orações',
  novenas: 'Espiritualidade · novenas',
  practices: 'Espiritualidade · terços e práticas',
  intentions: 'Espiritualidade · intenções',
  gratitude: 'Espiritualidade · agradecimentos',
  spiritualJournal: 'Espiritualidade · diário espiritual',
  religiousDates: 'Espiritualidade · datas religiosas',
  courses: 'Estudos · cursos',
  subjects: 'Estudos · disciplinas',
  studySessions: 'Estudos · sessões de estudo',
  assessments: 'Estudos · provas e trabalhos',
  reviews: 'Estudos · revisões',
  studyNotes: 'Estudos · anotações',
  materials: 'Estudos · materiais',
  events: 'Agenda · eventos',
  projects: 'Projetos',
  projectStages: 'Projetos · etapas',
  projectTasks: 'Projetos · tarefas',
  projectLogs: 'Projetos · histórico',
  libraryItems: 'Biblioteca',
  habitChecks: 'Hábitos · registros diários',
};

export const tableLabel = (name: string): string => TABLE_LABELS[name] ?? name;

/** Tabelas que não contam como "seus registros" (para lembretes de backup). */
export const SYSTEM_TABLES = new Set(['settings']);
