# Automação de conteúdo do Nookly

## Entrada semanal

```yaml
semana: 1
tema: escolher a próxima leitura pelo clima
carrosseis: 2
terceiro_carrossel: opcional
generos: [literatura brasileira, fantasia, suspense]
livros:
  - titulo: preencher após seleção
    autor: preencher após seleção
    fonte: link de referência verificado
funcao_nookly: organizar livros por status e acompanhar progresso
objetivo: conversa
campanha: instagram
```

## Pacote de saída

Gerar um pacote por semana em `docs/roteiros/semana-XX.md`, mantendo cada peça independente para revisão e exportação:

- `reel-editorial`: gancho, narração, cenas, texto na tela, legenda, CTA, duração e texto alternativo;
- `carrossel`: dois roteiros completos; cada um com 2–3 opções de capa, 4–7 slides com uma ideia por slide, indicação de asset, legenda, CTA e texto alternativo;
- `carrossel-opcional`: uma ideia adicional com ângulo, objetivo e gancho; só expandir para roteiro quando escolhida;
- `reel-nookly`: situação do leitor, função real, sequência de captura, narração, texto na tela, legenda e link da bio;
- `stories`: enquete, pergunta aberta e lembrete relacionados ao tema;
- `fontes`: URLs consultadas para afirmações de livros, autores e fatos.

Usar [roteiros semanais](roteiros-semanais-nookly.md) como índice e seguir a [skill e playbook de conteúdo](../.agents/skills/nookly-content/SKILL.md). Para gerar visuais, carregar `../carrosseis/marca/marca.json` e `manual.md`: acentos em sálvia, sem tokens terracota; manter os demais valores e assets oficiais. Renderizar só depois da aprovação do roteiro.

## Revisão visual de carrosséis

Reaproveitar a galeria e o slider em `carrosseis/index.html` para todas as ideias aprovadas para produção. Cada peça segue este fluxo:

1. Registrar a ideia e entregar o roteiro em texto, com duas ou três capas e uma recomendação.
2. Aguardar aprovação do roteiro antes de criar visuais.
3. Gerar uma versão em PNG 1080×1350 e 2160×2700; inspecionar cada slide nas duas resoluções.
4. Entregar na galeria com legenda, downloads e controle de aprovação por versão.
5. Se houver ajuste, criar `v2` sem sobrescrever a anterior. Só marcar como aprovada depois do retorno do usuário.

A aprovação na galeria significa revisão do material. Ela não agenda nem publica o post.

## Fluxo

`briefing → checagem de fontes e função → duas pautas de carrossel + Reels → aprovação dos roteiros → produção visual e revisão na galeria → pacote pronto para publicação`

O pacote deve expor um status por item: `ideia`, `roteiro_em_revisao`, `roteiro_aprovado`, `visual_em_revisao`, `aprovado_nao_publicado` ou `publicado`. Não publicar nem agendar automaticamente; aprovação visual não é confirmação de publicação. Atualizar para `publicado` somente após confirmação.

## Regras de validação

- Não inventar fatos bibliográficos, citações, opiniões de leitores ou experiências pessoais.
- Verificar título, autoria, sinopse e contexto em fonte confiável; avisar quando houver spoiler.
- Usar somente funções que estejam na versão publicada e gravar a interface real com biblioteca de demonstração.
- Não mostrar contas, bibliotecas, notas ou imagens privadas.
- Legendar vídeos, manter texto legível em celular e usar um CTA principal por post.
- Derivar termos de busca de consultas reais quando Creator Search Insights estiver disponível; não prometer alcance com base em volume de busca.
- Registrar formato, gênero e objetivo para alternar os temas nas semanas seguintes.
