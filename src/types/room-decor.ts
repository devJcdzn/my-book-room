import { hasChristmasGift } from '../utils/christmas-rewards';
import type { Genre } from '@/src/utils/sticker-rewards';

export type DecorModel = { id: string; name: string; collection: string; genres: Genre[]; cost: number; campaign?: string; placement: 'floor' | 'wall' | 'support'; bounds: { min: [number, number, number]; max: [number, number, number] } };
export const DECOR_MODELS: DecorModel[] = [
  {"id": "christmas-reading-tree", "name": "Pinheiro de leitura", "collection": "Natal no seu cantinho", "genres": [], "cost": 0, "campaign": "natal-2026", "placement": "support", "bounds": {"min": [-0.14674080908298492, 0.0, -0.14674080908298492], "max": [0.14674080908298492, 0.5450000166893005, 0.14674080908298492]}},
  {"id": "christmas-wrapped-gift", "name": "Presente com laço", "collection": "Natal no seu cantinho", "genres": [], "cost": 0, "campaign": "natal-2026", "placement": "support", "bounds": {"min": [-0.1513645052909851, 0.0, -0.13686448335647583], "max": [0.1513645052909851, 0.2664218544960022, 0.13686448335647583]}},
  {"id": "christmas-snow-globe", "name": "Globo de neve", "collection": "Natal no seu cantinho", "genres": [], "cost": 0, "campaign": "natal-2026", "placement": "support", "bounds": {"min": [-0.1479320377111435, 0.0, -0.1479320228099823], "max": [0.1479320377111435, 0.32999998331069946, 0.1479320228099823]}},
  {
    "id": "study-clasp-book",
    "name": "Livro com fecho",
    "collection": "Estudo encantado",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.18139836192131042,
        0.0,
        -0.2258983701467514
      ],
      "max": [
        0.20089836418628693,
        0.11239837855100632,
        0.2258983701467514
      ]
    }
  },
  {
    "id": "study-ink-quill",
    "name": "Tinteiro com pena",
    "collection": "Estudo encantado",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.09780198335647583,
        0.0,
        -0.09780198335647583
      ],
      "max": [
        0.16208775341510773,
        0.48799994587898254,
        0.09780198335647583
      ]
    }
  },
  {
    "id": "study-reading-candle",
    "name": "Vela de estudo",
    "collection": "Estudo encantado",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.12976408004760742,
        0.0,
        -0.12976408004760742
      ],
      "max": [
        0.12976408004760742,
        0.36999794840812683,
        0.12976408004760742
      ]
    }
  },
  {
    "id": "mare-amphora",
    "name": "Ânfora com faixa geométrica",
    "collection": "Maré mitológica",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.16333617269992828,
        0.0,
        -0.12706169486045837
      ],
      "max": [
        0.16333617269992828,
        0.34107905626296997,
        0.12706169486045837
      ]
    }
  },
  {
    "id": "mare-spiral-shell",
    "name": "Concha espiral sobre apoio",
    "collection": "Maré mitológica",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.16286450624465942,
        0.0,
        -0.10786449909210205
      ],
      "max": [
        0.16286450624465942,
        0.2559812366962433,
        0.10786449909210205
      ]
    }
  },
  {
    "id": "mare-stone-pedestal",
    "name": "Pedestal de pedra canelado",
    "collection": "Maré mitológica",
    "genres": [
      "fantasy"
    ],
    "cost": 1,
    "placement": "floor",
    "bounds": {
      "min": [
        -0.27179673314094543,
        0.0,
        -0.27179673314094543
      ],
      "max": [
        0.27179673314094543,
        0.7317967414855957,
        0.27179673314094543
      ]
    }
  },
  {
    "id": "archive-magnifier",
    "name": "Lupa sobre envelopes",
    "collection": "Arquivo de mistérios",
    "genres": [
      "mystery"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.18589837849140167,
        0.0,
        -0.1308983713388443
      ],
      "max": [
        0.18589837849140167,
        0.07891371846199036,
        0.18140214681625366
      ]
    }
  },
  {
    "id": "archive-pocket-watch",
    "name": "Relógio de bolso em suporte",
    "collection": "Arquivo de mistérios",
    "genres": [
      "mystery"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.17593201994895935,
        -0.06884758174419403,
        -0.2398432344198227
      ],
      "max": [
        0.157864511013031,
        0.10590507090091705,
        0.03993799164891243
      ]
    }
  },
  {
    "id": "archive-city-map",
    "name": "Quadro com mapa abstrato",
    "collection": "Arquivo de mistérios",
    "genres": [
      "mystery"
    ],
    "cost": 1,
    "placement": "wall",
    "bounds": {
      "min": [
        -0.3328644931316376,
        -0.3548755645751953,
        -0.030864495784044266
      ],
      "max": [
        0.3328644931316376,
        0.3548755645751953,
        0.06399999558925629
      ]
    }
  },
  {
    "id": "horror-web-book",
    "name": "Livro com teia em relevo",
    "collection": "Terror de papel",
    "genres": [
      "horror"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.15589837729930878,
        0.0,
        -0.20589837431907654
      ],
      "max": [
        0.15589837729930878,
        0.1014999970793724,
        0.20589837431907654
      ]
    }
  },
  {
    "id": "horror-ceramic-pumpkin",
    "name": "Abóbora cerâmica",
    "collection": "Terror de papel",
    "genres": [
      "horror"
    ],
    "cost": 1,
    "placement": "support",
    "bounds": {
      "min": [
        -0.11499996483325958,
        0.0,
        -0.11500000953674316
      ],
      "max": [
        0.11499999463558197,
        0.21523895859718323,
        0.1267988234758377
      ]
    }
  },
  {
    "id": "horror-dry-tree",
    "name": "Árvore seca em vaso",
    "collection": "Terror de papel",
    "genres": [
      "horror"
    ],
    "cost": 1,
    "placement": "floor",
    "bounds": {
      "min": [
        -0.2883562743663788,
        0.0,
        -0.17730942368507385
      ],
      "max": [
        0.2979656159877777,
        0.9692787528038025,
        0.17730942368507385
      ]
    }
  },
  {
    "id": "side-table-support",
    "name": "Mesa lateral",
    "collection": "Apoios",
    "genres": [],
    "cost": 0,
    "placement": "floor",
    "bounds": {
      "min": [
        -0.3387628495693207,
        0.0,
        -0.2887628674507141
      ],
      "max": [
        0.3387628495693207,
        0.5853104591369629,
        0.2887628674507141
      ]
    }
  },
  {
    "id": "low-shelf-support",
    "name": "Estante baixa",
    "collection": "Apoios",
    "genres": [],
    "cost": 0,
    "placement": "floor",
    "bounds": {
      "min": [
        -0.6137629151344299,
        0.0,
        -0.23876290023326874
      ],
      "max": [
        0.6137628555297852,
        0.9119091629981995,
        0.23876287043094635
      ]
    }
  }
];
export const decorModel = (id: string) => DECOR_MODELS.find(model => model.id === id);
export const ownsDecor = (id: string, redemptions: { packId: string; targetType?: string }[]) => Boolean(decorModel(id)?.campaign ? hasChristmasGift(redemptions) : decorModel(id)?.cost === 0 || redemptions.some(record => record.targetType === 'decoration' && record.packId === id));

export const DECOR_UTILITIES = {
  tabletop: 'Mesa e prateleira',
  wall: 'Parede',
  floor: 'Chão',
  support: 'Apoios',
} as const;
export type DecorUtility = keyof typeof DECOR_UTILITIES;
export function decorUtility(model: DecorModel): DecorUtility {
  if ((model.cost === 0 && !model.campaign) || model.id === 'mare-stone-pedestal') return 'support';
  return model.placement === 'support' ? 'tabletop' : model.placement;
}
