export type PlusOutcome = {
  icon: 'flame-outline' | 'calendar-outline' | 'hourglass-outline' | 'sparkles-outline' | 'heart-outline' | 'share-social-outline' | 'book-outline' | 'time-outline' | 'trophy-outline';
  title: string;
  description: string;
};

export const PLUS_GENERAL_PAYWALL = {
  eyebrow: 'Seu plano de leitura está pronto.',
  title: 'Ler com constância não é corrida, é hábito.',
  description: 'Preparamos o Nookly+ para ajudar você a transformar alguns minutos por dia em mais livros lidos até o fim.',
  action: 'Começar com Nookly+',
  outcomes: [
    {
      icon: 'calendar-outline',
      title: 'Planejamento por livro',
      description: 'Escolha uma data ou um ritmo e ajuste as páginas de cada dia conforme avança.',
    },
    {
      icon: 'sparkles-outline',
      title: 'Temas e selo Nookly+',
      description: 'Use Edição de Ouro ou Ouro escuro e exiba seu selo no perfil e na comunidade.',
    },
    {
      icon: 'flame-outline',
      title: 'Rotina diária sem pressão',
      description: 'Escolha minutos ou páginas por dia, nos dias da semana que fizerem sentido.',
    },
    {
      icon: 'heart-outline',
      title: 'Vitrine literária',
      description: 'Escolha até três livros para montar sua vitrine literária.',
    },
  ] satisfies readonly PlusOutcome[],
} as const;

export const PLUS_FEATURES = {
  routine: {
    eyebrow: 'Ler todos os dias, ou quase.',
    title: 'Um pouco de leitura. Mais vezes.',
    description: 'Escolha quanto ler por dia e em quantos dias da semana. As sessões do dia se somam para completar sua meta.',
    action: 'Criar minha rotina',
    preview: 'Você poderá ajustar minutos, páginas e dias da semana quando quiser.',
    withoutLabel: 'Sem rotina',
    withLabel: 'Com Nookly+',
    withoutStatValue: '0 / sem',
    withoutStatLabel: 'Apenas meta anual de livros concluídos',
    statValue: '20 min',
    statLabel: 'Leitura diária · 5 dias por semana',
    outcomes: [
      {
        icon: 'time-outline',
        title: 'Você troca horas de tela por minutos valiosos de leitura',
        description: 'Pequenas sessões ao longo do dia se somam até atingir sua meta diária.',
      },
      {
        icon: 'flame-outline',
        title: 'Você escolhe seu ritmo: 3, 5 ou 7 dias por semana',
        description: 'Uma rotina gentil que cabe na sua vida real sem gerar frustração.',
      },
      {
        icon: 'trophy-outline',
        title: 'Você acompanha a semana direto na mesa da sua sala',
        description: 'O progresso diário e semanal fica visível sempre que você abre o Nookly.',
      },
    ] satisfies readonly PlusOutcome[],
  },
  favorites: {
    eyebrow: 'Sua identidade como leitor.',
    title: 'Os livros que ficam com você.',
    description: 'Escolha até três livros para montar sua vitrine literária.',
    action: 'Montar minha vitrine',
    preview: 'Exiba até 3 livros com capas e lombadas escaneadas.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: '0 livros',
    withoutStatLabel: 'Vitrine literária bloqueada no perfil',
    statValue: 'Top 3',
    statLabel: 'Livros na sua vitrine literária',
    outcomes: [
      {
        icon: 'heart-outline',
        title: 'Você destaca as 3 obras que mais marcaram sua história',
        description: 'Uma prateleira dedicada no seu perfil para os livros da sua vida.',
      },
      {
        icon: 'book-outline',
        title: 'Suas capas e lombadas escaneadas ganham vida na estante',
        description: 'Acabamento físico realista sobre a madeira da prateleira.',
      },
      {
        icon: 'sparkles-outline',
        title: 'Você atualiza sua seleção sempre que um novo livro surpreender',
        description: 'Troque os destaques com um toque a partir do seu acervo.',
      },
    ] satisfies readonly PlusOutcome[],
  },
} as const;

export type PlusFeature = keyof typeof PLUS_FEATURES;
export function plusFeature(value: unknown): PlusFeature | null {
  return typeof value === 'string' && Object.hasOwn(PLUS_FEATURES, value) ? value as PlusFeature : null;
}
