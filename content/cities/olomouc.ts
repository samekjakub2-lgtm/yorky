import type { City } from '@/features/cities/types';

export const olomouc: City = {
  slug: 'olomouc',
  country: 'cz',
  nearby: ['brno', 'ostrava', 'praha'],
  guide: ['bisexuality', 'photos-location'],
  texts: {
    sk: {
      name: 'Olomouc',
      title: 'Olomouc: zoznamka pre gay a bi študentov aj miestnych',
      metaTitle: 'Gay zoznamka Olomouc – ľudia nablízku',
      description:
        'Gay, bi a queer muži v Olomouci a na Hanej. Yorky ukáže, kto je blízko – od Neředína po Novú Ulicu – a tvoju presnú polohu si nechá pre seba.',
      intro: [
        'Olomouc má jednu z najstarších univerzít v strednej Európe a počas semestra je cítiť, že študentov je tu na veľkosť mesta neobvykle veľa. Historické centrum so Súsoším Najsvätejšej Trojice je malé, ľudia sa míňajú stále na tých istých miestach – a anonymita je preto vzácnejšia, než by si čakal.',
        'Yorky ti ukáže mužov z Olomouca, Prostějova či Přerova podľa vzdialenosti, no iba v pásmach. Kto ťa uvidí v zozname „pod 1 km“, vie len to, že si niekde v okolí – nie na ktorej koľaji alebo v ktorom dome. Kto chce zostať v úzadí, vzdialenosť si skryje.',
      ],
      gridExample:
        'Z Neředína na Hornom námestí ti Yorky ukáže zhruba 3 km, z Novej Ulice podobne. Prostějov je od Olomouca asi 20 km, Přerov približne 25 km.',
      faq: [
        {
          question: 'Olomouc je malá. Nebude hneď jasné, kto som?',
          answer:
            'Preto Yorky nikdy neukazuje viac než pásmo vzdialenosti a fotky tváre môžeš mať v súkromnom albume. Vidia ich iba tí, ktorým album v chate odomkneš.',
        },
        {
          question: 'Na semester odchádzam na Erasmus. Môžem si profil pozastaviť?',
          answer:
            'Poloha sa na pozadí nesleduje, takže v okolí zostaneš tam, kde si Yorky otvoril naposledy. Ak sa chceš na čas stiahnuť, skry vzdialenosť a online stav, s prémiom zapni inkognito – alebo účet zmaž aj so všetkými fotkami a správami.',
        },
        {
          question: 'Môžem písať niekomu, kto mi nedal like?',
          answer:
            'Áno, chat je otvorený aj bez vzájomného like. Kto o kontakt nestojí, môže ťa zablokovať – a ty jeho.',
        },
      ],
    },
    cs: {
      name: 'Olomouc',
      title: 'Gay seznamka Olomouc: studenti i místní v okolí',
      metaTitle: 'Gay seznamka Olomouc – lidé nablízku',
      description:
        'Gay, bi a queer muži v Olomouci a na Hané. Yorky ukáže, kdo je blízko – od Neředína po Novou Ulici – a tvou přesnou polohu si nechá pro sebe.',
      intro: [
        'Olomouc má druhou nejstarší univerzitu v Česku a během semestru je znát, že studentů je tu na velikost města neobvykle hodně. Historické centrum se Sloupem Nejsvětější Trojice je malé, lidé se míjejí pořád na stejných místech – a anonymita je proto vzácnější, než bys čekal.',
        'Yorky ti ukáže muže z Olomouce, Prostějova nebo Přerova podle vzdálenosti, ale jen v pásmech. Kdo tě v seznamu uvidí „pod 1 km“, ví jen to, že jsi někde v okolí – ne na které koleji nebo ve kterém domě. Kdo chce zůstat v pozadí, vzdálenost si skryje.',
      ],
      gridExample:
        'Z Neředína na Horní náměstí ti Yorky ukáže zhruba 3 km, z Nové Ulice podobně. Prostějov je od Olomouce asi 20 km, Přerov přibližně 25 km.',
      faq: [
        {
          question: 'Olomouc je malá. Nebude hned jasné, kdo jsem?',
          answer:
            'Proto Yorky nikdy neukazuje víc než pásmo vzdálenosti a fotky obličeje můžeš mít v soukromém albu. Vidí je jen ti, kterým album v chatu odemkneš.',
        },
        {
          question: 'Na semestr odjíždím na Erasmus. Můžu si profil pozastavit?',
          answer:
            'Poloha se na pozadí nesleduje, takže v okolí zůstaneš tam, kde jsi Yorky otevřel naposledy. Pokud se chceš na čas stáhnout, skryj vzdálenost a online stav, s prémiem zapni inkognito – nebo účet smaž i se všemi fotkami a zprávami.',
        },
        {
          question: 'Můžu psát někomu, kdo mi nedal like?',
          answer:
            'Ano, chat je otevřený i bez vzájemného like. Kdo o kontakt nestojí, může tě zablokovat – a ty jeho.',
        },
      ],
    },
  },
};
