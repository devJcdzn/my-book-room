# Apresentação das coleções

Ordem: Original, Botânica, Ateliê, Biblioteca, Observatório e Casa de Chá.

Cada coleção tem três imagens sem texto, com transparência:

| Sufixo | Dimensões | Uso |
| --- | --- | --- |
| `complete` | 1600 × 1600 | Visão completa, catálogo e seleção da coleção |
| `portrait` | 1200 × 1600 | Composição vertical para paywall, com espaço para a interface |
| `detail` | 1600 × 1200 | Ângulo alternativo para galeria e apresentação dos móveis |

PNG para composição e edição; WebP para versões mais leves. O manifesto relaciona nomes, coleções, arquivos, dimensões e pesos. `collections-overview.jpg` mostra as seis coleções na ordem do catálogo.

Cenas renderizadas a partir dos GLBs atuais do projeto, com materiais originais dos móveis e as paletas oficiais de paredes e piso. A Original usa Azul Névoa e Freixo Acinzentado. A janela Original é reconstruída com o desenho simples da janela procedural. Planta e livro são acessórios compartilhados; o gato não integra as imagens das coleções.

Câmera ortográfica com projeção 2:1, iluminação fixa acima e à esquerda, escala de mesa 1.04 e assento/almofada 0.9 conforme o app. Exportação a 2× e redução única Lanczos. Os modelos do app não foram modificados.

`collections-showcase.blend` contém as seis cenas editáveis. Para regenerar:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b output/room-collections/teahouse-collection.blend --python output/collection-showcase/render.py
python3 output/collection-showcase/finish.py
```

O segundo comando precisa de Pillow. As imagens estão preparadas para uso posterior; não incluem preços, bloqueios, direitos de acesso ou implementação de paywall.
