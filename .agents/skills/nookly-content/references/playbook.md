# Playbook de conteúdo social do Nookly

## Objetivo editorial

Falar com leitores no Brasil de um jeito útil, acolhedor e específico. A referência estrutural é o perfil Ziggur: abrir com um gancho reconhecível, desenvolver o contexto de uma obra ou situação de leitura, deixar uma ideia para levar e terminar com uma pergunta que convide à conversa. Adaptamos essa estrutura; não copiamos textos, frases recorrentes ou identidade visual.

O post deve fazer sentido para quem ainda não conhece o app. A biblioteca, o progresso e o diário mostram como o Nookly acompanha a leitura; a sala personalizável é um diferencial visual. Não reduzir a comunicação a uma sequência de anúncios.

## Ritmo e rotação

Planejar por semana:

- 1 Reel editorial sobre livro, gênero ou experiência de leitura;
- 2 carrosséis completos;
- 1 Reel demonstrando uma função real do app;
- Stories derivados dos temas, com enquete, pergunta ou lembrete.

Uma terceira pauta de carrossel é opcional. Ela entra quando acrescenta um ângulo próprio e há capacidade para roteiro, revisão visual e conferência; não precisa ser publicada toda semana. Alternar livros e ideias, vida de leitor, produto em uso e conversa. Variar gêneros ao longo do mês sem forçar menções a obras específicas.

## Banco inicial de pautas

São conceitos para a primeira rotação, não roteiros aprovados. Os quatro temas existentes continuam como primeira pauta de cada semana; a segunda pauta completa o novo ritmo. O item opcional só vira roteiro quando escolhido.

| Semana | Carrossel base já roteirizado | Segunda pauta | Terceira pauta opcional |
| --- | --- | --- | --- |
| 1 | “O que você quer sentir na próxima leitura?” — v1 aprovada na galeria, não publicada | “Sua pilha de leitura não é uma dívida”: organizar próximos livros como possibilidades, sem transformar a ordem em meta | “Ler mais de um livro ao mesmo tempo”: pergunta sobre como cada pessoa acompanha leituras paralelas |
| 2 | “Não precisa escrever uma resenha” — roteiro inicial em `docs/roteiros/semana-02.md` | “Continuo, pauso ou deixo?”: três perguntas pessoais para decidir o que fazer com uma leitura, sem regra universal | “O que você gostaria de lembrar deste capítulo?”: uma pergunta curta para guardar uma impressão sem resumir a trama |
| 3 | “Como voltar a um livro depois de uma pausa” — roteiro inicial em `docs/roteiros/semana-03.md` | “Alternando livros sem perder o fio”: registrar, com palavras próprias, onde parou em cada leitura | “Uma leitura que mudou com o tempo”: convite para contar como o próprio momento alterou a experiência, sem revelar o final |
| 4 | “Como falar de um livro sem dar spoiler” — roteiro inicial em `docs/roteiros/semana-04.md` | “Clube do livro sem cobrança”: perguntas que incluem quem ainda está lendo ou prefere não terminar | “Que pergunta faz você querer conversar sobre um livro?”: pauta de participação para comentários e Stories |

Antes de reaproveitar uma pauta, comparar com o registro `carrosseis/carrosseis.json` e os roteiros existentes. Para temas sobre obras, autores ou contexto histórico, acrescentar fontes confiáveis ao roteiro; se não houver fonte, manter a ideia no campo da experiência pessoal do leitor, sem apresentá-la como fato geral.

## Estrutura das peças

### Carrossel

- 4–7 slides; uma ideia por slide e progressão que faça sentido ao salvar ou compartilhar.
- Apresentar 2–3 opções de capa e recomendar uma com motivo editorial curto.
- Encerrar com uma conclusão ou pergunta e um CTA principal. O CTA pode pedir comentário ou salvamento; usar download quando a peça explicar uma utilidade do app.
- Entregar legenda, CTA, texto alternativo, assets/capturas necessários e fontes.
- Não numerar os slides. Não montar arte antes de o usuário aprovar o roteiro.

### Reel

- Separar Reel editorial de Reel de produto. No editorial, o app é opcional; no Reel de produto, mostrar uma tarefa completa usando a versão publicada e gravação real.
- Entregar gancho, duração aproximada, cenas, narração ou texto na tela, legenda, CTA e texto alternativo.
- Gravar com dados demonstrativos. Não mostrar bibliotecas privadas, notas pessoais ou informação de conta.

### Stories

Derivar do post da semana: uma enquete simples, uma pergunta aberta ou um lembrete. Manter a pergunta direta e não inventar respostas ou depoimentos para preencher a conversa.

## Produção visual e aprovação

1. Ler o manual e o registro de gosto antes de cada carrossel. Usar a galeria de `carrosseis/index.html` e as peças aprovadas como referência de navegação, legenda, exportação e aprovação por versão.
2. Esperar a aprovação do roteiro. Após ela, montar slides com os assets disponíveis em `landing/assets/3d/` e capturas reais do app quando explicarem uma função. Não criar uma interface fictícia nem recolorir assets ou ícone.
3. Seguir os tokens e regras atuais de `carrosseis/marca/manual.md`: família terracota fora dos tokens gráficos dos posts; manter os demais valores e as cores originais dos assets. Não reproduzir regras de cor à mão se o manual tiver mudado.
4. Exportar 1080×1350 e 2160×2700. Inspecionar todos os slides nas duas dimensões em busca de corte, sobreposição, contraste ruim, texto pequeno ou encostado à borda.
5. Entregar na galeria com legenda e controles de versão. Ajustes geram `v2`, `v3` e preservam as anteriores. Registrar aprovação, recusa ou ajuste em `carrosseis/GOSTO.md` na mesma rodada.

A galeria organiza a revisão do material; não agenda nem publica. Marcar como publicada apenas depois de uma publicação confirmada pelo usuário.

## Pacote semanal para automação

Cada item deve ser independente e exportável, com estes campos:

```yaml
id: semana-XX-formato-tema
formato: carrossel | reel-editorial | reel-nookly | stories
pilar: livros-e-ideias | vida-de-leitor | nookly-em-uso | conversa
objetivo: conversa | salvamentos | descoberta-do-app
status: ideia
gancho: ""
roteiro: []
legenda: ""
cta: ""
texto_alternativo: ""
assets: []
fontes: []
```

Status permitidos: `ideia`, `roteiro_em_revisao`, `roteiro_aprovado`, `visual_em_revisao`, `aprovado_nao_publicado` e `publicado`. Não avançar status com base numa suposição: a aprovação é explícita e `publicado` requer confirmação posterior.

## Checagem antes da entrega

- A pauta acrescenta algo ao que já está roteirizado e publicado?
- O gancho corresponde ao conteúdo entregue, sem promessa exagerada?
- As afirmações sobre livro e produto têm fonte ou demonstração verificável?
- A peça pode interessar ao leitor antes de pedir download?
- Há um CTA, texto alternativo e uma legenda que funciona fora do roteiro?
- Se for visual, cada dimensão foi inspecionada e a aprovação está registrada no estado correto?
