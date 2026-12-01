import type { City } from '@/features/cities/types';

export const zilina: City = {
  slug: 'zilina',
  country: 'sk',
  nearby: ['trencin', 'banska-bystrica', 'ostrava'],
  guide: ['photos-location', 'first-date'],
  texts: {
    sk: {
      name: 'Žilina',
      title: 'Žilina a okolie: zoznamka pre gay a bi mužov',
      metaTitle: 'Gay zoznamka Žilina – muži z okolia',
      description:
        'Gay, bi a queer muži zo Žiliny, Kysúc a Turca. Yorky ukáže, kto je blízko – od Vlčiniec po Hliny – a nikomu neprezradí tvoju presnú polohu.',
      intro: [
        'Žilina je mesto, kam sa chodí za prácou: fabriky v okolí, univerzita, nemocnica, k tomu ľudia z Kysúc, Turca a Považia, ktorí sem denne dochádzajú. Po šichte je Mariánske námestie plné, no kto chce spoznať niekoho nového a nechce to riešiť pred kolegami, vytiahne radšej telefón.',
        'Yorky je postavené presne na to. V okolí uvidíš mužov zo Žiliny aj z dedín pod Malou Fatrou, zoradených podľa vzdialenosti, ale bez súradníc a bez mapy. Ak si medzi ľuďmi, ktorí o tebe nevedia, vzdialenosť si skryješ a nikto nebude tušiť, odkiaľ píšeš.',
      ],
      gridExample:
        'Z Vlčiniec do Hlín ti aplikácia ukáže okolo 2 km, zo Solinkov do centra podobne. Niekto z Rajca alebo z Kysuckého Nového Mesta už spadne do pásma nad 10 km.',
      faq: [
        {
          question: 'Pracujem na zmeny. Uvidí niekto, kedy som bol naposledy online?',
          answer:
            'Nie. Ostatní vidia nanajvýš „online“ v posledných minútach, nikdy čas poslednej aktivity – a aj to si môžeš v nastaveniach vypnúť.',
        },
        {
          question: 'Ukáže mi Yorky aj ľudí z Martina alebo z Ostravy?',
          answer:
            'Áno, ak používajú Yorky. Martin je asi 30 km, Ostrava zhruba 100 km – objavia sa ďalej v zozname, pretože okolie radí ľudí od najbližších.',
        },
        {
          question: 'Môžem mať profil úplne bez fotky?',
          answer:
            'Môžeš. Pomôže, ak napíšeš pár viet o sebe a čo hľadáš. Fotky, ktoré nechceš ukazovať všetkým, daj do súkromného albumu a odomkni ich v chate.',
        },
      ],
    },
    cs: {
      name: 'Žilina',
      title: 'Žilina a okolí: seznamka pro gay a bi muže',
      metaTitle: 'Gay seznamka Žilina – muži z okolí',
      description:
        'Gay, bi a queer muži ze Žiliny, Kysuc a Turce. Yorky ukáže, kdo je blízko – od Vlčinců po Hliny – a nikomu neprozradí tvou přesnou polohu.',
      intro: [
        'Žilina je město, kam se jezdí za prací: továrny v okolí, univerzita, nemocnice a k tomu lidé z Kysuc, Turce a Pováží, kteří sem denně dojíždějí. Po směně je Mariánské náměstí plné, ale kdo chce poznat někoho nového a nechce to řešit před kolegy, sáhne radši po telefonu.',
        'Yorky je postavené přesně na tohle. V okolí uvidíš muže ze Žiliny i z vesnic pod Malou Fatrou, seřazené podle vzdálenosti, ale bez souřadnic a bez mapy. Pokud jsi mezi lidmi, kteří o tobě nevědí, vzdálenost skryješ a nikdo nebude tušit, odkud píšeš.',
      ],
      gridExample:
        'Z Vlčinců do Hlin ti aplikace ukáže kolem 2 km, ze Solinek do centra podobně. Někdo z Rajce nebo z Kysuckého Nového Mesta už spadne do pásma nad 10 km.',
      faq: [
        {
          question: 'Pracuju na směny. Uvidí někdo, kdy jsem byl naposledy online?',
          answer:
            'Ne. Ostatní vidí nanejvýš „online“ v posledních minutách, nikdy čas poslední aktivity – a i to si můžeš v nastavení vypnout.',
        },
        {
          question: 'Ukáže mi Yorky i lidi z Martina nebo z Ostravy?',
          answer:
            'Ano, pokud Yorky používají. Martin je asi 30 km, Ostrava zhruba 100 km – objeví se dál v seznamu, protože okolí řadí lidi od nejbližších.',
        },
        {
          question: 'Můžu mít profil úplně bez fotky?',
          answer:
            'Můžeš. Pomůže, když napíšeš pár vět o sobě a co hledáš. Fotky, které nechceš ukazovat všem, dej do soukromého alba a odemkni je v chatu.',
        },
      ],
    },
  },
};
