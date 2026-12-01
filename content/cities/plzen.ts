import type { City } from '@/features/cities/types';

export const plzen: City = {
  slug: 'plzen',
  country: 'cz',
  nearby: ['praha', 'brno'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Plzeň',
      title: 'Plzeň a západné Čechy: zoznamka pre gay a bi mužov',
      metaTitle: 'Gay zoznamka Plzeň – muži v okolí',
      description:
        'Gay, bi a queer muži v Plzni a v západných Čechách. Okolie podľa vzdialenosti od Bor po Lochotín, bez presnej polohy, po slovensky aj po česky.',
      intro: [
        'Plzeň pozná každý kvôli pivu, no mesto je aj univerzitné a priemyselné centrum západných Čiech a v roku 2015 bolo Európskym hlavným mestom kultúry. Do fabrík a na Západočeskú univerzitu sem prichádzajú ľudia z celého kraja, často aj zo Slovenska, a nemecká hranica je kúsok za humnami.',
        'Na zoznamovanie tu platí to isté čo v každom menšom veľkomeste: ľudia sa poznajú cez prácu a známych. Yorky ti ukáže mužov z Plzne a okolia podľa pásma vzdialenosti, no nikomu neprezradí tvoju adresu. Fotky nahráš bez EXIF údajov a tie najosobnejšie odomkneš iba vybraným ľuďom.',
      ],
      gridExample:
        'Z Lochotína na Bory ti Yorky ukáže okolo 4 km, zo Slovan do centra zhruba 2 km. Praha je od Plzne asi 90 km, takže ľudia odtiaľ budú hlboko v zozname.',
      faq: [
        {
          question: 'Pracujem v Plzni na zmeny. Vie niekto, kedy som online?',
          answer:
            'Ostatní vidia iba to, či si bol online v posledných minútach – nikdy presný čas. Online stav si môžeš v nastaveniach úplne vypnúť.',
        },
        {
          question: 'Uvidím aj ľudí z Nemecka?',
          answer:
            'Ak používajú Yorky, áno. Aplikácia je však po česky a po slovensky, takže väčšina ľudí v okolí bude z Česka.',
        },
        {
          question: 'Ako zistím, že je profil skutočný?',
          answer:
            'Pomôže krátky videohovor ešte pred stretnutím. Ak sa ti profil nezdá, nahlás ho – nahlásenia preverujeme ručne.',
        },
      ],
    },
    cs: {
      name: 'Plzeň',
      title: 'Plzeň a západní Čechy: seznamka pro gay a bi muže',
      metaTitle: 'Gay seznamka Plzeň – muži v okolí',
      description:
        'Gay, bi a queer muži v Plzni a v západních Čechách. Okolí podle vzdálenosti od Bor po Lochotín, bez přesné polohy, s neutrální ikonou a bez reklam.',
      intro: [
        'Plzeň zná každý kvůli pivu, město je ale i univerzitní a průmyslové centrum západních Čech a v roce 2015 bylo Evropským hlavním městem kultury. Do továren a na Západočeskou univerzitu sem jezdí lidé z celého kraje, často i ze Slovenska, a německá hranice je kousek za humny.',
        'Pro seznamování tu platí totéž co v každém menším velkoměstě: lidé se znají přes práci a známé. Yorky ti ukáže muže z Plzně a okolí podle pásma vzdálenosti, ale nikomu neprozradí tvou adresu. Fotky nahraješ bez EXIF údajů a ty nejosobnější odemkneš jen vybraným lidem.',
      ],
      gridExample:
        'Z Lochotína na Bory ti Yorky ukáže kolem 4 km, ze Slovan do centra zhruba 2 km. Praha je od Plzně asi 90 km, takže lidé odtamtud budou hluboko v seznamu.',
      faq: [
        {
          question: 'Pracuju v Plzni na směny. Ví někdo, kdy jsem online?',
          answer:
            'Ostatní vidí jen to, jestli jsi byl online v posledních minutách – nikdy přesný čas. Online stav si můžeš v nastavení úplně vypnout.',
        },
        {
          question: 'Uvidím i lidi z Německa?',
          answer:
            'Pokud používají Yorky, ano. Aplikace je ale česky a slovensky, takže většina lidí v okolí bude z Česka.',
        },
        {
          question: 'Jak poznám, že je profil skutečný?',
          answer:
            'Pomůže krátký videohovor ještě před schůzkou. Pokud se ti profil nezdá, nahlas ho – nahlášení prověřujeme ručně.',
        },
      ],
    },
  },
};
