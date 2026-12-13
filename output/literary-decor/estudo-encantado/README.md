# Estudo encantado — piloto 3D

Produzido via MCP no Blender aberto. A cena inicial e os assets anteriores foram preservados. O arquivo `estudo-encantado.blend` está aberto na composição sobre a mesa aprovada.

## Fichas

| Objeto | Identidade e peças | Medidas aproximadas em tiles | Apoio |
| --- | --- | --- | --- |
| Livro com fecho | Duas capas verdes, bloco creme, lombada com duas faixas e fecho latão | 0,37 × 0,44 × 0,13 | Capa inferior |
| Tinteiro com pena | Corpo azul opaco, gargalo latão, haste e lâmina curva sólida | 0,25 × 0,18 × 0,59 | Base do frasco |
| Vela de estudo | Castiçal largo, corpo creme, duas gotas e chama estática | 0,25 × 0,25 × 0,45 | Base do castiçal |

Pivô dos três modelos no plano de apoio, em (0, 0, 0). Unidade vertical √(2/3), câmera ortográfica com elevação de 30°, iluminação superior esquerda. Contorno geométrico de 0,002 unidades, materiais foscos e sem dependência de texturas externas. Referência: sala e mesa em `output/room-3d-prototype/glb-approved`.

## Entrega e verificação

- Três GLBs independentes, quatro vistas por objeto, `four-views.jpg`, `desk-preview.png` e `collection-preview.png`.
- `manifest.json`: dimensões, triângulos incluindo contornos, materiais, bytes e resultado da reimportação dos GLBs.
- GLBs reimportados com dimensões preservadas, base Z=0 e sem câmeras/luzes. Apoios conferidos na mesa existente.
- Preço futuro: 1 crédito compatível com Fantasia ou Universal por objeto. É apenas metadado; não concede acesso nem altera saldo no app.
- Integração, posicionamento interativo, visual em dispositivo e desempenho móvel ainda não validados. Arte entregue para aprovação, sem expansão para outras coleções.

`build.py` reproduz a construção em uma nova cena do Blender, sem apagar cenas anteriores. Executar somente quando se desejar gerar outra cópia do piloto.
