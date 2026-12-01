import type { City } from '@/features/cities/types';

export const brno: City = {
  slug: 'brno',
  country: 'cz',
  nearby: ['olomouc', 'bratislava', 'praha'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Brno',
      title: 'Brno: gay a bi muži z okolia, bez presnej polohy',
      metaTitle: 'Gay zoznamka Brno – ľudia nablízku',
      description:
        'Zoznamka pre gay, bi a queer mužov v Brne. Študenti aj miestni, od Kráľovho Poľa po Líšeň – zoradení podľa vzdialenosti, bez súradníc a bez reklám.',
      intro: [
        'Brno je mesto študentov. Masarykova univerzita, technika a ďalšie školy sem každú jeseň privedú desaťtisíce ľudí, medzi nimi veľa Slovákov, pre ktorých je Brno bližšie k domovu než Praha. Atmosféra je uvoľnená, no tiež platí, že kto sem prišiel kvôli štúdiu, nemusí chcieť, aby sa o ňom doma dozvedeli z cudzieho telefónu.',
        'Yorky ti ukáže mužov z celého Brna a okolia, po slovensky aj po česky. Vidíš pásmo vzdialenosti, nie adresu, a to isté vidia ostatní o tebe. Ak bývaš na internáte so stovkou ďalších ľudí, pásmo „< 1 km“ nič neprezradí – a vzdialenosť si môžeš aj úplne skryť.',
      ],
      gridExample:
        'Z Kráľovho Poľa do centra ti Yorky ukáže zhruba 3 km, z Líšne alebo z Bystrca skôr 7 až 9 km. Bratislava a Viedeň sú od Brna približne 130 km.',
      faq: [
        {
          question: 'Študujem v Brne, ale som zo Slovenska. Uvidia ma ľudia z domova?',
          answer:
            'Uvidia ťa iba tí, ktorí sú blízko miesta, kde máš Yorky práve otvorené. Kým si v Brne, ľudia z tvojho mesta na Slovensku ťa v okolí nevidia – ak si niekto nezmení polohu cestovaním.',
        },
        {
          question: 'Je Yorky v Brne po slovensky?',
          answer:
            'Áno, jazyk aplikácie si nastavíš sám a môže sa líšiť od jazyka ľudí, s ktorými píšeš. Čeština a slovenčina sú rovnocenné.',
        },
        {
          question: 'Ako si vybrať fotky, aby ma nespoznali spolužiaci?',
          answer:
            'Nepoužívaj tie isté fotky ako na Instagrame, orež pozadie a fotky tváre daj do súkromného albumu. Pred nahraním z nich Yorky aj tak odstráni EXIF údaje.',
        },
      ],
    },
    cs: {
      name: 'Brno',
      title: 'Seznamka pro gay a bi muže v Brně: kdo je blízko',
      metaTitle: 'Gay seznamka Brno – lidé nablízku',
      description:
        'Seznamka pro gay, bi a queer muže v Brně. Studenti i místní, od Králova Pole po Líšeň – seřazení podle vzdálenosti, bez souřadnic a bez reklam.',
      intro: [
        'Brno je město studentů. Masarykova univerzita, VUT a další školy sem každý podzim přivedou desítky tisíc lidí, mezi nimi spoustu Slováků, pro které je Brno blíž domovu než Praha. Atmosféra je uvolněná, ale platí i to, že kdo sem přišel studovat, nemusí chtít, aby se o něm doma dozvěděli z cizího telefonu.',
        'Yorky ti ukáže muže z celého Brna a okolí, česky i slovensky. Vidíš pásmo vzdálenosti, ne adresu, a to samé vidí ostatní o tobě. Pokud bydlíš na koleji se stovkou dalších lidí, pásmo „< 1 km“ nic neprozradí – a vzdálenost si můžeš i úplně skrýt.',
      ],
      gridExample:
        'Z Králova Pole do centra ti Yorky ukáže zhruba 3 km, z Líšně nebo z Bystrce spíš 7 až 9 km. Bratislava a Vídeň jsou od Brna přibližně 130 km.',
      faq: [
        {
          question: 'Studuju v Brně, ale jsem z menšího města. Uvidí mě lidi z domova?',
          answer:
            'Uvidí tě jen ti, kdo jsou blízko místa, kde máš Yorky právě otevřené. Dokud jsi v Brně, lidé z tvého města tě v okolí nevidí – pokud zrovna nepřijedou za tebou.',
        },
        {
          question: 'Můžu si psát se Slováky, když mám aplikaci česky?',
          answer:
            'Samozřejmě. Jazyk aplikace si nastavuje každý sám, čeština a slovenština jsou rovnocenné a rozumíte si i bez překladu.',
        },
        {
          question: 'Jak vybrat fotky, aby mě nepoznali spolužáci?',
          answer:
            'Nepoužívej stejné fotky jako na Instagramu, ořízni pozadí a fotky obličeje dej do soukromého alba. Před nahráním z nich Yorky stejně odstraní EXIF údaje.',
        },
      ],
    },
  },
};
