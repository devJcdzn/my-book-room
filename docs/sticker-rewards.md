# Recompensas de stickers

Catálogo inicial: 9 gêneros, 10 conjuntos e 48 PNGs locais. Os nomes das séries são referências internas; a interface exibe nomes genéricos. Os assets seguem empacotados no app e funcionam offline.

Cada obra concluída rende 1 crédito, sem repetir em releituras. Um gênero gera crédito específico, vários gêneros geram um crédito flexível (“Fantasia ou Romance”) e uma obra sem classificação confirmada gera crédito Universal. Créditos ficam no histórico mesmo após a exclusão do livro; correções alteram apenas créditos que ainda não foram usados.

O custo é a quantidade de gêneros do conjunto. “Estudo encantado” é inicial e gratuito; “Jardim lunar” e “Céu de tempestade” custam 2. O pagamento é calculado com créditos específicos, mistos compatíveis, específicos repetidos de um gênero do conjunto e, por último, universais. A tela Recompensas mostra saldo, custo, compatibilidade, livros usados e saldo restante antes de confirmar.

`stickerRewards` e `stickerRedemptions` fazem parte do snapshot atual da biblioteca. Resgates guardam o conjunto, os IDs dos créditos consumidos e a data; o saldo é derivado desses registros. A migração de escolhas antigas preserva conjuntos liberados, completa o custo com créditos disponíveis e compensa o que faltar sem criar saldo negativo ou dívida futura. A versão do snapshot impede que clientes antigos sobrescrevam o ledger.

Os stickers conquistados podem ser usados em capas de coleções do diário e em até três posições de notas/memórias. O seletor e a validação no estado da aplicação usam o mesmo catálogo local, mesmo quando o app está offline.
