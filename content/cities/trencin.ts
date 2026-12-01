import type { City } from '@/features/cities/types';

export const trencin: City = {
  slug: 'trencin',
  country: 'sk',
  nearby: ['zilina', 'trnava', 'brno'],
  guide: ['photos-location', 'first-date'],
  texts: {
    sk: {
      name: 'Trenčín',
      title: 'Zoznamka v Trenčíne: gay a bi muži z Považia',
      metaTitle: 'Gay zoznamka Trenčín – muži z Považia',
      description:
        'Gay, bi a queer muži z Trenčína a Považia. Vidíš, kto je blízko – od sídliska Juh po Opatovú – a tvoju presnú polohu nikto nedostane.',
      intro: [
        'Trenčín je mesto pod hradom, cez ktoré tečie Váh a ktoré bolo v roku 2026 Európskym hlavným mestom kultúry. Program priniesol nové priestory a nových ľudí, no všedné dni tu stále patria univerzite, nemocnici a firmám v okolí. Komunita je menšia a ľudia sa skôr stretnú na nábreží než na veľkej akcii.',
        'Yorky je na to, aby si sa s nimi spojil bez toho, aby si musel komukoľvek ukazovať, kde presne bývaš. Okolie radí mužov podľa pásma vzdialenosti, poloha sa ukladá iba zaokrúhlená a ak chceš, vzdialenosť si úplne vypneš. Česká hranica je kúsok, takže uvidíš aj ľudí zo Zlínska.',
      ],
      gridExample:
        'Zo sídliska Juh do centra ti Yorky ukáže okolo 2 km, z Opatovej zhruba 5 km. Nové Mesto nad Váhom je asi 25 km, Dubnica bližšie – tam budú pásma po piatich kilometroch.',
      faq: [
        {
          question: 'Uvidím aj Čechov z druhej strany hranice?',
          answer:
            'Áno, ak používajú Yorky. Aplikácia je v slovenčine aj češtine a okolie neberie ohľad na hranice, iba na vzdialenosť.',
        },
        {
          question: 'Je Trenčín na zoznamku dosť malý na to, aby ma spoznali?',
          answer:
            'V menšom meste je opatrnosť na mieste. Profil môže byť bez tváre, vzdialenosť skrytá a online stav vypnutý. Fotky tváre ukážeš iba tomu, komu odomkneš súkromný album.',
        },
        {
          question: 'Musím zadávať svoju orientáciu?',
          answer:
            'Nie. Väčšina údajov v profile je dobrovoľná. Vyplň len to, čo chceš ukázať – a kedykoľvek to môžeš zmeniť alebo zmazať.',
        },
      ],
    },
    cs: {
      name: 'Trenčín',
      title: 'Seznamka v Trenčíně: gay a bi muži z Pováží',
      metaTitle: 'Gay seznamka Trenčín – muži z Pováží',
      description:
        'Gay, bi a queer muži z Trenčína a Pováží. Vidíš, kdo je blízko – od sídliště Juh po Opatovou – a tvou přesnou polohu nikdo nedostane.',
      intro: [
        'Trenčín je město pod hradem, kterým protéká Váh a které bylo v roce 2026 Evropským hlavním městem kultury. Program přinesl nové prostory a nové lidi, ale všední dny tu dál patří univerzitě, nemocnici a firmám v okolí. Komunita je menší a lidé se spíš potkají na nábřeží než na velké akci.',
        'Yorky je tu od toho, aby ses s nimi spojil, aniž bys komukoli ukazoval, kde přesně bydlíš. Okolí řadí muže podle pásma vzdálenosti, poloha se ukládá jen zaokrouhlená, a pokud chceš, vzdálenost úplně vypneš. Česká hranice je kousek, takže uvidíš i lidi ze Zlínska.',
      ],
      gridExample:
        'Ze sídliště Juh do centra ti Yorky ukáže kolem 2 km, z Opatové zhruba 5 km. Nové Mesto nad Váhom je asi 25 km, Dubnica blíž – tam už budou pásma po pěti kilometrech.',
      faq: [
        {
          question: 'Uvidím i Čechy z druhé strany hranice?',
          answer:
            'Ano, pokud používají Yorky. Aplikace je ve slovenštině i češtině a okolí nebere ohled na hranice, jen na vzdálenost.',
        },
        {
          question: 'Není Trenčín na seznamku tak malý, že mě poznají?',
          answer:
            'V menším městě je opatrnost na místě. Profil může být bez obličeje, vzdálenost skrytá a online stav vypnutý. Fotky obličeje ukážeš jen tomu, komu odemkneš soukromé album.',
        },
        {
          question: 'Musím vyplňovat svou orientaci?',
          answer:
            'Ne. Většina údajů v profilu je dobrovolná. Vyplň jen to, co chceš ukázat – a kdykoli to můžeš změnit nebo smazat.',
        },
      ],
    },
  },
};
