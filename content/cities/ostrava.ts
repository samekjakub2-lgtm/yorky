import type { City } from '@/features/cities/types';

export const ostrava: City = {
  slug: 'ostrava',
  country: 'cz',
  nearby: ['olomouc', 'zilina', 'brno'],
  guide: ['photos-location', 'first-date'],
  texts: {
    sk: {
      name: 'Ostrava',
      title: 'Ostrava a Sliezsko: zoznamka pre gay, bi a queer mužov',
      metaTitle: 'Gay zoznamka Ostrava – muži z okolia',
      description:
        'Muži z Ostravy, Poruby aj z celého kraja. Yorky ukáže, kto je blízko, po česky aj po slovensky – bez presnej polohy a s neutrálnou ikonou.',
      intro: [
        'Ostrava sa za posledné roky premenila: z mesta baní a hút na mesto festivalov, študentov a industriálnych pamiatok, kde sa v Dolných Vítkoviciach chodí na koncerty. Ľudia sú tu priami a s humorom, no zároveň je to región, kde sa o súkromných veciach nehovorí nahlas – a kde sú poľská aj slovenská hranica na dosah.',
        'Yorky ti ukáže mužov z Ostravy, Poruby, Havířova aj spoza hraníc, ak aplikáciu používajú. Vidíš iba pásma vzdialenosti, nikdy presnú polohu, a rovnako ťa vidia ostatní. Ak sa nechceš ukazovať vôbec, vzdialenosť si skryješ alebo prepneš do inkognita.',
      ],
      gridExample:
        'Z Poruby do centra ti Yorky ukáže okolo 6 km, z Hrabůvky zhruba 4 km. Havířov je asi 15 km a Žilina na Slovensku zhruba 100 km.',
      faq: [
        {
          question: 'Uvidím aj ľudí z Poľska alebo zo Slovenska?',
          answer:
            'Ak používajú Yorky, áno – okolie neberie ohľad na hranice. Aplikácia je však po česky a po slovensky, takže najviac ľudí bude z Česka a Slovenska.',
        },
        {
          question: 'Bývam v menšom meste v kraji. Nebudem tam jediný?',
          answer:
            'Okolie ti ukáže ľudí od najbližších, takže uvidíš aj tých z Ostravy a ďalších miest. Kto je ďalej ako 10 km, je zobrazený v pásmach po 5 km.',
        },
        {
          question: 'Čo uvidí niekto, kto mi zoberie odomknutý telefón?',
          answer:
            'Ikona Yorky je neutrálne „Y“ a upozornenia nemajú text ani mená. Ak však aplikáciu sám otvorí, uvidí ju – preto je dobré mať telefón zamknutý.',
        },
      ],
    },
    cs: {
      name: 'Ostrava',
      title: 'Ostrava a Slezsko: seznamka pro gay, bi a queer muže',
      metaTitle: 'Gay seznamka Ostrava – muži z okolí',
      description:
        'Muži z Ostravy, Poruby i z celého kraje. Yorky ukáže, kdo je blízko – bez přesné polohy, s neutrální ikonou na ploše a bez reklam.',
      intro: [
        'Ostrava se za posledních pár let proměnila: z města dolů a hutí na město festivalů, studentů a industriálních památek, kde se v Dolních Vítkovicích chodí na koncerty. Lidé jsou tu přímí a s humorem, zároveň je to ale kraj, kde se o soukromých věcech nemluví nahlas – a kde jsou polská i slovenská hranice na dosah.',
        'Yorky ti ukáže muže z Ostravy, Poruby, Havířova i zpoza hranic, pokud aplikaci používají. Vidíš jen pásma vzdálenosti, nikdy přesnou polohu, a stejně tě vidí ostatní. Pokud se nechceš ukazovat vůbec, vzdálenost skryješ nebo přepneš do inkognita.',
      ],
      gridExample:
        'Z Poruby do centra ti Yorky ukáže kolem 6 km, z Hrabůvky zhruba 4 km. Havířov je asi 15 km a Žilina na Slovensku zhruba 100 km.',
      faq: [
        {
          question: 'Uvidím i lidi z Polska nebo ze Slovenska?',
          answer:
            'Pokud používají Yorky, ano – okolí nebere ohled na hranice. Aplikace je ale česky a slovensky, takže nejvíc lidí bude z Česka a ze Slovenska.',
        },
        {
          question: 'Bydlím v menším městě v kraji. Nebudu tam sám?',
          answer:
            'Okolí ti ukáže lidi od nejbližších, takže uvidíš i ty z Ostravy a dalších měst. Kdo je dál než 10 km, je zobrazený v pásmech po 5 km.',
        },
        {
          question: 'Co uvidí někdo, kdo mi vezme odemčený telefon?',
          answer:
            'Ikona Yorky je neutrální „Y“ a upozornění nemají text ani jména. Když ale aplikaci sám otevře, uvidí ji – proto je dobré mít telefon zamčený.',
        },
      ],
    },
  },
};
