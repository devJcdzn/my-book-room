# Nookly — landing

Landing estática com uma função para as prévias dos links. Para testar localmente:

```bash
python3 -m http.server 4173 --directory landing
```

## Publicação e verificação do Google OAuth

Na Vercel, use `landing` como Root Directory, sem comando de build. O `vercel.json` redireciona `/privacy` para `/privacy.html`; esse redirecionamento só é aplicado pela Vercel, não pelo servidor Python acima.

Após publicar, confira as páginas sem estar autenticado e configure no Google Auth Platform:

- Nome do aplicativo: `Nookly: Sua biblioteca pessoal`.
- Página inicial: `https://www.nooklyapp.site/`.
- Política de privacidade: `https://www.nooklyapp.site/privacy.html`, a mesma página vinculada na landing.
- Domínio autorizado: `nooklyapp.site`, com propriedade verificada.

Confira os escopos efetivamente solicitados pelo provedor Google no Supabase e declarados no console: o app usa login e perfil básico, sem integração com Gmail, Drive, contatos ou calendário. Somente depois de validar a publicação e essas configurações, reenvie para verificação. Alterações nos arquivos não atualizam automaticamente o console OAuth nem confirmam aprovação pelo Google.

## Lista antiga do TestFlight

As inscrições públicas foram encerradas. `GET` e `POST` na função existente retornam HTTP 410 com `{"error":"waitlist_closed"}`. A função não consulta nem altera a tabela `testflight_waitlist`; os registros antigos permanecem intactos.

Para publicar o encerramento no Supabase:

```bash
npx supabase functions deploy testflight-waitlist
```

Não apague a tabela nem os registros existentes. `landing/config.js` aponta para o link de campanha da App Store usado pelos botões da landing.

## Reserva de nome de usuário

A página `/reservar-usuario` consulta e grava reservas na tabela `username_reservations` por meio da função `reserve-username`. A migration correspondente está em `supabase/migrations/20261111000100_username_reservations.sql`; aplique-a pelo fluxo de banco do projeto antes de publicar a função. A função usa a chave de serviço apenas no servidor e deixa a tabela inacessível às chaves públicas.

`landing/config.js` contém a URL do Supabase e a chave publishable do projeto para chamar a função. Essa chave é pública por definição; nunca coloque uma chave `secret` ou `service_role` na landing. Os arquivos locais não aplicam a migration nem publicam a função automaticamente.

O caminho curto `/reservar-usuario` é um rewrite da Vercel; no servidor local do README, abra `/reservar-usuario.html` diretamente.

## Lista do Beta Android

A subpage `/android` (`landing/android.html`) recebe e-mails de contas Google Play para o Beta Android e grava na tabela `android_beta_waitlist` por meio da Edge Function `android-beta-waitlist` (`supabase/functions/android-beta-waitlist/index.ts`). A lista mantém WhatsApp, X ou Instagram como preferências opcionais, e o e-mail como contato para o convite. Nenhum email é enviado automaticamente após o cadastro. O recadastro no mesmo navegador recupera a escolha por um token de sessão; em outro navegador, a página confirma com segurança que o email já está inscrito, sem revelar @, emitir token ou enviar mensagem. A migration `20261214000400_android_beta_preference_access.sql` é legado já aplicado e não é usada pelo fluxo atual. Aplique as migrations necessárias e publique a função com:

```bash
npx supabase db push
npx supabase functions deploy android-beta-waitlist
```

Para encerrar as inscrições sem alterar código, defina o segredo `ANDROID_BETA_CLOSED=true` nas secrets do Supabase. No servidor local do README, abra `/android.html` diretamente (o caminho curto `/android` é um rewrite da Vercel).

Após a inscrição, a pessoa pode escolher WhatsApp, X ou Instagram; os @ ficam salvos junto à preferência. O webhook `ANDROID_BETA_DISCORD_WEBHOOK_URL` recebe cada nova inscrição e cada preferência alterada, com e-mail, origem, canal e @ quando houver. O aviso de WhatsApp representa uma escolha, não confirma entrada no grupo.

O projeto separado `nookly-android-beta-ops` envia individualmente convites personalizados por MillionSend apenas para endereços explícitos fornecidos no pedido. Antes do envio, o usuário deve adicioná-los aos testadores do Play Console. A prévia mascara os endereços e o envio só acontece com `--send`; não há consulta à lista de espera nem automação acionada pelo cadastro. Configure a chave restrita e o remetente no `.env` privado do utilitário, nunca na landing, na Edge Function ou neste repositório.

## Atribuição orgânica

- Botões da landing: campanha `site` (link já configurado em `config.js`).
- Bio do TikTok: https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=tiktok&mt=8
- Bio do Instagram: https://apps.apple.com/app/apple-store/id6810810549?pt=128672223&ct=instagram&mt=8
- A campanha `landing` também foi criada no App Store Connect; use-a apenas se houver um posicionamento separado da landing que justifique distingui-la de `site`.

Os links medem a origem por plataforma no App Store Connect. A rede social continua sendo a fonte das métricas de cada vídeo. A Apple pode atrasar a consolidação e oculta campanha com menos de cinco downloads de primeira vez.

## Identidade e imagens

Paleta do app: creme, sálvia e terracota. Ícone e Niko vêm de `assets/` do projeto. Os arquivos `*-iphone.webp` foram exportados dos mockups com telas reais do arquivo Figma BJ-Screenshots (página 0:1, nós 4054:26, 4054:54, 4054:82 e 4054:110). Para atualizar as telas, exporte esses mockups novamente e substitua as imagens. A fonte Playfair Display é servida localmente.

Termos, privacidade e suporte descrevem o login opcional, a sincronização, as compras avulsas de coleções e a lista encerrada do TestFlight.

## Prévias de links

A Vercel serve /app/@usuario e /app/@usuario/room por api/preview.mjs, com Node 22.12+ e sharp. Execute npm ci em landing e use vercel dev para testar as funções. O servidor estático só exibe o HTML original. Aplique 20261216000500_community_preview.sql antes do deploy. Configure SUPABASE_SERVICE_ROLE_KEY como segredo exclusivamente no servidor da Vercel para o projeto de config.js. Nunca inclua essa chave no cliente. Sem ela, o site entrega a prévia genérica.

A função lê a edição do perfil e o livro ativo somente da biblioteca pública. Para cantinhos, usa a última captura enviada pelo dono ao compartilhar o link no app. O bucket room-previews é privado. O período público e a seleção da biblioteca precisam coincidir com a captura. Sem mídia, a prévia usa a ilustração correspondente. Links de biblioteca, perfis privados, indisponibilidade e erros usam a prévia genérica. Serviços externos podem manter cópias das imagens já compartilhadas.
