import type { City } from '@/features/cities/types';

export const trnava: City = {
  slug: 'trnava',
  country: 'sk',
  nearby: ['bratislava', 'nitra', 'trencin'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Trnava',
      title: 'Gay a bi muži v Trnave: kto je blízko, bez presnej polohy',
      metaTitle: 'Gay zoznamka Trnava – muži nablízku',
      description:
        'Zoznamka pre gay, bi a queer mužov v Trnave a okolí. Ľudia z mesta aj z Bratislavy, zoradení podľa vzdialenosti – bez súradníc a bez reklám.',
      intro: [
        'Trnava žije v rytme medzi Bratislavou a vlastnými hradbami. Veľa ľudí ráno odchádza do hlavného mesta, iní prichádzajú do automobilky alebo na dve univerzity. Kostolov je tu toľko, že mesto volajú malý Rím – a kto je gay alebo bi, vie, že nie každý okolo to musí vedieť hneď.',
        'Yorky ti nechá rozhodnúť, kedy a komu sa ukážeš. V okolí uvidíš mužov z Trnavy aj tých, ktorí sú práve na ceste z Bratislavy, ale vždy len ako pásmo vzdialenosti. Fotky sú bez EXIF údajov a upozornenia neprezradia ani meno, ani text.',
      ],
      gridExample:
        'Z Družby do centra ti Yorky ukáže zhruba 2 km, z Prednádražia ešte menej. Bratislava je od Trnavy asi 45 km, takže ľudia odtiaľ budú v pásme 45 km.',
      faq: [
        {
          question: 'Dochádzam do Bratislavy. Uvidím ľudí z Trnavy alebo z Bratislavy?',
          answer:
            'Tých, ktorí sú blízko miesta, kde aplikáciu práve otvoríš. Ráno v Trnave uvidíš Trnavčanov, cez obed v Bratislave Bratislavčanov. Poloha sa aktualizuje iba keď máš Yorky otvorené.',
        },
        {
          question: 'Môžu ma ľudia nájsť podľa mena?',
          answer:
            'V Yorky sa nevyhľadáva podľa mena ani e-mailu. Ostatní ťa nájdu iba v okolí – a ak si zapneš skrytie vzdialenosti, ani tam nebude jasné, ako blízko si.',
        },
        {
          question: 'Čo sa stane s mojimi dátami, keď účet zmažem?',
          answer:
            'Zmazanie je naozajstné: zmiznú fotky, správy, lajky aj predplatné. Predtým si môžeš stiahnuť všetky svoje dáta v jednom súbore.',
        },
      ],
    },
    cs: {
      name: 'Trnava',
      title: 'Gay a bi muži v Trnavě: kdo je blízko, bez přesné polohy',
      metaTitle: 'Gay seznamka Trnava – muži nablízku',
      description:
        'Seznamka pro gay, bi a queer muže v Trnavě a okolí. Lidé z města i z Bratislavy, seřazení podle vzdálenosti – bez souřadnic a bez reklam.',
      intro: [
        'Trnava žije v rytmu mezi Bratislavou a vlastními hradbami. Hodně lidí ráno odjíždí do hlavního města, jiní přijíždějí do automobilky nebo na dvě univerzity. Kostelů je tu tolik, že se městu říká malý Řím – a kdo je gay nebo bi, ví, že ne každý kolem to musí vědět hned.',
        'Yorky tě nechá rozhodnout, kdy a komu se ukážeš. V okolí uvidíš muže z Trnavy i ty, kdo jsou zrovna na cestě z Bratislavy, ale vždy jen jako pásmo vzdálenosti. Fotky jsou bez EXIF údajů a upozornění neprozradí jméno ani text.',
      ],
      gridExample:
        'Z Družby do centra ti Yorky ukáže zhruba 2 km, z Prednádražia ještě méně. Bratislava je od Trnavy asi 45 km, takže lidé odtamtud budou v pásmu 45 km.',
      faq: [
        {
          question: 'Dojíždím do Bratislavy. Uvidím lidi z Trnavy, nebo z Bratislavy?',
          answer:
            'Ty, kdo jsou blízko místa, kde aplikaci právě otevřeš. Ráno v Trnavě uvidíš Trnavany, v poledne v Bratislavě Bratislavany. Poloha se aktualizuje jen když máš Yorky otevřené.',
        },
        {
          question: 'Můžou mě lidé najít podle jména?',
          answer:
            'V Yorky se nevyhledává podle jména ani e-mailu. Ostatní tě najdou jen v okolí – a když si zapneš skrytí vzdálenosti, ani tam nebude jasné, jak blízko jsi.',
        },
        {
          question: 'Co se stane s mými daty, když účet smažu?',
          answer:
            'Smazání je skutečné: zmizí fotky, zprávy, lajky i předplatné. Předtím si můžeš stáhnout všechna svá data v jednom souboru.',
        },
      ],
    },
  },
};
