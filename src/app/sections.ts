/**
 * Mapa das áreas do EIXO. Fonte única para o menu lateral, as rotas
 * e o acesso rápido da Visão geral.
 */
export type SectionId =
  | 'overview'
  | 'finance'
  | 'health'
  | 'mind'
  | 'studies'
  | 'journal'
  | 'memories'
  | 'spirituality'
  | 'agenda'
  | 'projects'
  | 'library';

export interface Section {
  id: SectionId;
  path: string;
  label: string;
  /** Frase curta, em tom editorial, exibida no cabeçalho da página. */
  tagline: string;
  /** O que será construído nesta área (exibido até o módulo ficar pronto). */
  planned: string[];
  /** Etapa do cronograma em que o módulo é desenvolvido. */
  stage: string;
}

export const SECTIONS: Section[] = [
  {
    id: 'overview',
    path: '/',
    label: 'Visão geral',
    tagline: 'O painel da sua vida, num só olhar.',
    planned: [],
    stage: '5',
  },
  {
    id: 'finance',
    path: '/financas',
    label: 'Finanças',
    tagline: 'Receitas, despesas, patrimônio e planos.',
    planned: [
      'Receitas e despesas com categorias personalizáveis',
      'Contas a pagar e a receber, vencimentos e recorrências',
      'Cartões de crédito, faturas e parcelamentos',
      'Orçamento mensal por categoria',
      'Patrimônio, investimentos e reserva de emergência',
      'Metas financeiras e gráficos de evolução',
    ],
    stage: '4a',
  },
  {
    id: 'health',
    path: '/saude',
    label: 'Saúde',
    tagline: 'Alimentação, treinos e evolução corporal.',
    planned: [
      'Refeições do dia com soma automática de calorias',
      'Meta diária editável e anel de calorias restantes',
      'Cadastro próprio de alimentos e porções',
      'Check-in de treinos e calendário de frequência',
      'Peso, gordura corporal, medidas e fotos de evolução',
    ],
    stage: '4b',
  },
  {
    id: 'mind',
    path: '/mente',
    label: 'Mente & Vida',
    tagline: 'A temporada que você está vivendo.',
    planned: [
      'Minha Temporada — a fase atual, com carta para o futuro',
      'Encerrar uma temporada e iniciar outra, preservando o histórico',
      'Objetivos de curto, médio e longo prazo',
      'Planejamento mensal, conquistas, reflexões e aprendizados',
    ],
    stage: '4c',
  },
  {
    id: 'studies',
    path: '/estudos',
    label: 'Estudos',
    tagline: 'A graduação e tudo o que você aprende.',
    planned: [
      'Graduação, instituição e disciplinas',
      'Cronograma, metas semanais e sessões de estudo',
      'Provas, trabalhos e revisões',
      'Anotações, materiais e acompanhamento de progresso',
    ],
    stage: '4f',
  },
  {
    id: 'journal',
    path: '/diario',
    label: 'Diário',
    tagline: 'Um feed só seu, sem plateia.',
    planned: [
      'Publicações curtas ou longas, com data e hora automáticas',
      'Categorias, tags e pesquisa',
      'Fotografias anexadas',
    ],
    stage: '4d',
  },
  {
    id: 'memories',
    path: '/memorias',
    label: 'Memórias',
    tagline: 'Photodumps de cada fase.',
    planned: [
      'Álbuns com várias fotografias, legendas e locais',
      'Mosaico e linha do tempo por mês e ano',
      'Controle do espaço ocupado no dispositivo',
    ],
    stage: '4d',
  },
  {
    id: 'spirituality',
    path: '/espiritualidade',
    label: 'Espiritualidade',
    tagline: 'Oração, gratidão e caminhada de fé.',
    planned: [
      'Novenas com acompanhamento dia a dia',
      'Terços realizados e histórico de orações',
      'Orações favoritas e pessoais, intenções e agradecimentos',
      'Diário espiritual e calendário litúrgico',
    ],
    stage: '4e',
  },
  {
    id: 'agenda',
    path: '/agenda',
    label: 'Agenda',
    tagline: 'Todos os seus dias, reunidos.',
    planned: [
      'Visões mensal, semanal e diária',
      'Compromissos, contas, provas, treinos e novenas no mesmo calendário',
      'Datas importantes',
    ],
    stage: '4g',
  },
  {
    id: 'projects',
    path: '/projetos',
    label: 'Projetos',
    tagline: 'Ideias que viram realidade, etapa por etapa.',
    planned: [
      'Projetos com objetivo, prazo e status',
      'Etapas, tarefas e histórico de progresso',
    ],
    stage: '4g',
  },
  {
    id: 'library',
    path: '/biblioteca',
    label: 'Biblioteca',
    tagline: 'Livros, filmes, frases e referências.',
    planned: [
      'Livros, filmes e séries',
      'Frases, ideias, links e referências',
      'Conteúdos para estudar e recomendações recebidas',
    ],
    stage: '4g',
  },
];

export const sectionById = (id: SectionId): Section =>
  SECTIONS.find((s) => s.id === id)!;

/** Numeração editorial: 01, 02, ... */
export const sectionNumber = (id: SectionId): string =>
  String(SECTIONS.findIndex((s) => s.id === id) + 1).padStart(2, '0');
