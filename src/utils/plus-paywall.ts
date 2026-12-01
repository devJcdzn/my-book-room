export type PlusOutcome = {
  icon: 'flame-outline' | 'calendar-outline' | 'hourglass-outline' | 'sparkles-outline' | 'heart-outline' | 'share-social-outline' | 'book-outline' | 'time-outline' | 'trophy-outline';
  title: string;
  description: string;
};

export type PlusTestimonial = {
  id: string;
  name: string;
  role: string;
  initial: string;
  color: string;
  rating: 5;
  quote: string;
};

export const PLUS_GENERAL_PAYWALL = {
  eyebrow: 'Seu plano de leitura está pronto.',
  title: 'Ler com constância não é corrida, é hábito.',
  description: 'Preparamos o Nookly+ para ajudar você a transformar alguns minutos por dia em mais livros lidos até o fim.',
  action: 'Começar com Nookly+',
  statValue: '5x',
  statLabel: 'Mais constância',
  socialProof: {
    rating: '4,9',
    reviewsCount: '2.400+',
    reviewsLabel: 'Avaliações 5 estrelas',
    usersLabel: 'Leitores no Nookly',
    headline: 'Junte-se a milhares de leitores.',
  },
  outcomes: [
    {
      icon: 'flame-outline',
      title: 'Rotina diária sem pressão',
      description: 'Escolha minutos ou páginas por dia, nos dias da semana que fizerem sentido.',
    },
    {
      icon: 'calendar-outline',
      title: 'Seu mês estampado por capas',
      description: 'Reveja cada dia de leitura com as capas dos livros que acompanharam você.',
    },
    {
      icon: 'hourglass-outline',
      title: 'Tempo exato até a última página',
      description: 'Saiba quantas horas faltam para terminar cada livro no seu ritmo real.',
    },
    {
      icon: 'sparkles-outline',
      title: 'Favoritos no perfil e retrospectivas',
      description: 'Destaque sua estante de favoritos e compartilhe cards com temas exclusivos.',
    },
  ] satisfies readonly PlusOutcome[],
  testimonials: [
    {
      id: 'mariana',
      name: 'Mariana Costa',
      role: '18 livros concluídos',
      initial: 'M',
      color: '#657457',
      rating: 5,
      quote: 'Eu sempre abandonava minhas metas em fevereiro. Trocar para 20 minutinhos por dia no Nookly+ me fez voltar a ler todas as noites sem culpa.',
    },
    {
      id: 'lucas',
      name: 'Lucas Ferreira',
      role: 'Leitor diário',
      initial: 'L',
      color: '#B65A3D',
      rating: 5,
      quote: 'Ver o calendário do mês todo preenchido com as capas dos livros que li dá um orgulho absurdo. Virou meu ritual antes de dormir.',
    },
    {
      id: 'beatriz',
      name: 'Beatriz Almeida',
      role: 'Romances e ensaios',
      initial: 'B',
      color: '#4F7480',
      rating: 5,
      quote: 'A estimativa de tempo para terminar o livro mudou tudo. Quando vejo que faltam só 2 horas, dá aquele gás para chegar ao capítulo final.',
    },
  ] satisfies readonly PlusTestimonial[],
} as const;

export const PLUS_FEATURES = {
  activity: {
    eyebrow: 'Cada leitura deixa um rastro.',
    title: 'Sua leitura, dia após dia.',
    description: 'Veja os dias em que você leu e os livros que fizeram parte de cada um deles.',
    action: 'Desbloquear meu calendário',
    preview: 'Alterne acima para comparar a visão com e sem Nookly+.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: 'Bloqueado',
    withoutStatLabel: 'Histórico visual de capas e mapa indisponível',
    statValue: '365 dias',
    statLabel: 'Calendário completo com capas e mapa de atividade',
    outcomes: [
      {
        icon: 'book-outline',
        title: 'Você enxerga cada dia preenchido pelas capas dos livros que leu',
        description: 'Um histórico visual que dá orgulho de abrir a cada semana.',
      },
      {
        icon: 'calendar-outline',
        title: 'Você acompanha sua constância ao longo dos meses e do ano',
        description: 'Alterne entre o mosaico de capas e o mapa de calor quando quiser.',
      },
      {
        icon: 'trophy-outline',
        title: 'Você guarda o dia exato em que concluiu cada livro',
        description: 'Cada leitura finalizada fica marcada no calendário com acesso direto à conclusão.',
      },
    ] satisfies readonly PlusOutcome[],
  },
  estimate: {
    eyebrow: 'No seu ritmo, página por página.',
    title: 'Saiba o que falta para a última página.',
    description: 'Transforme seu ritmo de leitura em uma estimativa de tempo para terminar cada livro.',
    action: 'Desbloquear minhas estimativas',
    preview: 'A estimativa acompanha automaticamente suas sessões cronometradas.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: '? h ? min',
    withoutStatLabel: 'Apenas contagem de páginas restantes',
    statValue: '3h 20m',
    statLabel: 'Tempo restante estimado no seu ritmo de leitura',
    outcomes: [
      {
        icon: 'hourglass-outline',
        title: 'Você sabe exatamente quantas horas faltam para fechar o livro',
        description: 'Chega de olhar para 180 páginas sem saber quanto tempo aquilo leva.',
      },
      {
        icon: 'time-outline',
        title: 'A previsão evolui junto com a sua velocidade real',
        description: 'Cada sessão no cronômetro refina o cálculo para aquele livro específico.',
      },
      {
        icon: 'sparkles-outline',
        title: 'Você mantém o embalo na reta final da leitura',
        description: 'Ver que faltam poucas horas motiva a concluir antes de começar outro.',
      },
    ] satisfies readonly PlusOutcome[],
  },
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
    description: 'Dê aos seus favoritos um lugar especial na estante do seu perfil.',
    action: 'Montar minha estante de favoritos',
    preview: 'Exiba até 3 livros com capas e lombadas escaneadas.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: '0 livros',
    withoutStatLabel: 'Estante de destaque bloqueada no perfil',
    statValue: 'Top 3',
    statLabel: 'Livros favoritos em destaque na estante do perfil',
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
        description: 'Troque os favoritos com um toque a partir do seu acervo.',
      },
    ] satisfies readonly PlusOutcome[],
  },
  share: {
    eyebrow: 'Celebre cada capítulo.',
    title: 'Sua jornada merece ser compartilhada.',
    description: 'Leve sua retrospectiva para fora do Nookly, com temas exclusivos e as capas dos seus livros.',
    action: 'Desbloquear minhas retrospectivas',
    preview: 'Gere cards da semana, do mês ou do ano prontos para Stories.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: 'Apenas texto',
    withoutStatLabel: 'Sem exportação da retrospectiva visual',
    statValue: '3 formatos',
    statLabel: 'Retrospectivas da Semana, Mês e Ano com temas exclusivos',
    outcomes: [
      {
        icon: 'share-social-outline',
        title: 'Você transforma seu período de leitura em um card editorial',
        description: 'Mostre tempo lido, páginas, ritmo e todas as capas do período.',
      },
      {
        icon: 'sparkles-outline',
        title: 'Você personaliza as cores e o tema da sua retrospectiva',
        description: 'Paletas pensadas para combinar com o clima das suas leituras.',
      },
      {
        icon: 'book-outline',
        title: 'Pronto para postar nos Stories ou guardar de recordação',
        description: 'Exportação limpa e em alta definição com um único toque.',
      },
    ] satisfies readonly PlusOutcome[],
  },
  journalShare: {
    eyebrow: 'Cada leitura vira recordação.',
    title: 'Compartilhe o diário de cada livro.',
    description: 'Transforme sessões, memórias e stickers em uma linha do tempo editorial pronta para os Stories.',
    action: 'Desbloquear diário compartilhável',
    preview: 'Personalize cores pela capa, textura do papel e escolha quais registros entram na imagem.',
    withoutLabel: 'Sem Nookly+',
    withLabel: 'Com Nookly+',
    withoutStatValue: 'Só no app',
    withoutStatLabel: 'Diário de leitura visível apenas na sua estante',
    statValue: 'Story HD',
    statLabel: 'Linha do tempo editorial com capa, memórias e stickers',
    outcomes: [
      {
        icon: 'book-outline',
        title: 'Sua linha do tempo do livro em formato editorial',
        description: 'Reúna datas, sessões, memórias favoritas e conclusão em uma única arte.',
      },
      {
        icon: 'sparkles-outline',
        title: 'Papel tingido pela capa, texturas e seus stickers',
        description: 'Alterne entre linho, pontilhado ou botânico e dê destaque aos stickers das suas notas.',
      },
      {
        icon: 'share-social-outline',
        title: 'Curadoria completa pronta para postar nos Stories',
        description: 'Escolha exatamente quais registros aparecem e exporte em alta definição.',
      },
    ] satisfies readonly PlusOutcome[],
  },
} as const;

export type PlusFeature = keyof typeof PLUS_FEATURES;
export function plusFeature(value: unknown): PlusFeature | null {
  return typeof value === 'string' && Object.hasOwn(PLUS_FEATURES, value) ? value as PlusFeature : null;
}
