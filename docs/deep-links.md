# Deep links Nookly

Os links HTTPS usam `/app/` para não capturar as páginas da landing:

- `https://nooklyapp.site/app/books`
- `https://nooklyapp.site/app/book-progress?bookId=ID`
- `https://nooklyapp.site/app/reading-insights`
- `https://nooklyapp.site/app/reading-timer?sessionId=ID`
- `https://nooklyapp.site/app/@usuario` (perfil público ou privado encontrado pelo `@`)
- `https://nooklyapp.site/app/@usuario/room` (cantinho 3D)
- `https://nooklyapp.site/app/@usuario/library` (biblioteca pública; aceita `?bookTitle=...`)

`www.nooklyapp.site` também é aceito. O esquema legado `mybookroom://` continua disponível, inclusive no retorno OAuth e nos controles nativos de leitura. IDs de livros/sessões precisam existir na biblioteca da conta; links não compartilham nem importam dados de outra conta.

O destino aceito é guardado localmente por até 24 horas. A rota transitória `open-link` aguarda hidratação/autenticação. O destino só é retomado após concluir ou pular o onboarding, a recompensa e o paywall de encerramento; recompensas de livros também têm prioridade. Códigos OAuth não são guardados nessa fila. Sites externos, páginas da landing e rotas internas de recompensa não são destinos permitidos.

## Associação do domínio

`landing/.well-known/apple-app-site-association` declara `4T33U224F6.com.devjc.bookroom` e o prefixo `/app/*`.

`landing/.well-known/assetlinks.json` declara `com.bookroom.app` com dois SHA-256: certificado EAS conferido no CLI e certificado de assinatura Google Play informado pelo responsável. Não confundir o certificado de upload com o de assinatura do Google Play.

Ambos os hosts devem servir os dois arquivos com HTTP 200, sem autenticação nem redirecionamento. O apex foi conectado diretamente à produção da Vercel, substituindo seu redirecionamento global para www. A landing continua disponível nos dois hosts. A configuração `vercel.json` define JSON para o AASA e uma página de abertura quando o app não estiver instalado.

## Validação

- `npm run typecheck`, `npm run lint`, `npm test`.
- Conferir os arquivos HTTPS publicados e seu conteúdo nos dois hosts.
- Novos binários iOS e Android são obrigatórios para receber os entitlements e intent filters. Runtime: `1.2-reading-session-links-v1`.
- Em iPhone, tocar em um link a partir de Notas/Mensagens, com app aberto, fechado, durante onboarding e recompensas. A navegação dentro do mesmo domínio no Safari pode permanecer no navegador.
- Android: `adb shell pm verify-app-links --re-verify com.bookroom.app`, seguido de `adb shell pm get-app-links com.bookroom.app`. Abrir `adb shell am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://nooklyapp.site/app/reading-insights'`.
- Repetir com instalação assinada pelo Google Play, offline após verificação, links inválidos, IDs ausentes, login e recompensa pendente.

As checagens de código e domínio não substituem validação dos novos binários em aparelhos.

## Publicação de 21/11/2026

Arquivos e fallback publicados no deployment `dpl_DGVR5WQqVcauUZmnf2ZXGw6xyQPJ` do projeto `house-projects/nookly-lib`, sobre a landing de produção `483e4f5`, sem publicar outras alterações locais. Os dois arquivos de associação e `/app/reading-insights` responderam HTTP 200, sem redirect, no apex e em www. O JSON público corresponde aos arquivos locais. A CDN da Apple (`app-site-association.cdn-apple.com/a/v1/nooklyapp.site`) também retornou HTTP 200 com a associação correta.

O prebuild temporário confirmou `com.apple.developer.associated-domains` com ambos os hosts no iOS e o filtro `autoVerify=true` com `/app/` no Android. Novos binários e validação em aparelhos continuam necessários.
