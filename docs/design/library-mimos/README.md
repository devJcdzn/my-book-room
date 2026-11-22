# Mimos artesanais da biblioteca

Nove sprites de frente, com câmera perpendicular à estante: vela, planta, abajur, caneca, folhas, gato, ampulheta, globo e porta-livros. Produzidos pela ferramenta imagegen integrada, a partir do piloto aprovado, sem usar CLI/API de geração de imagens. `prompts.json` guarda os prompts finais; `source/` preserva os PNGs originais e sua transparência. O manifesto relaciona fontes, sprites otimizados e dimensões de apresentação.

`assets/library-mimos/frontal/` contém os WebP usados no app, exportados em resolução 4× com alpha preservado. As dimensões são compartilhadas pelo componente de mimos e pelo cálculo dos cards. Não há vídeos, downloads ou dependências novas no runtime.

## Integração

Os cinco IDs antigos foram preservados. Os novos são `cat`, `hourglass`, `globe` e `bookend`. O limite de três mimos, as posições entre os livros, os temas e as regras de acesso continuam os mesmos. Backup e sincronização reutilizam o catálogo existente, sem migração SQL.

Chama, vapor, folhagem, respiração e areia usam Reanimated. O abajur muda a iluminação em 180 ms, sem pulsação. Folhas, gato, ampulheta, globo e porta-livros reagem ao toque. O suporte do globo e o vaso ficam em camadas estáticas. Ciclos são cancelados fora da tela, ao trocar de aba, ao colocar o app em segundo plano e com Reduzir Movimento. As miniaturas do catálogo e os cards de compartilhamento são estáticos; a prévia principal da personalização acompanha sua visibilidade.

## Conferência

A galeria em `videos/library-mimos-frontal/` compara os mesmos arquivos em fundos claro/escuro e documenta a intenção do movimento. É um estudo de assets, não captura da interface nativa.

Checagens de catálogo/backup/posicionamento, typecheck, lint e exportação do bundle iOS verificam integração de código e arquivos. Fluidez, interação com arraste e composição final precisam ser conferidas no iPhone e Android; não foram medidas em release nesta entrega.
