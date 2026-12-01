import type { City } from '@/features/cities/types';

export const presov: City = {
  slug: 'presov',
  country: 'sk',
  nearby: ['kosice', 'banska-bystrica'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Prešov',
      title: 'Gay a bi muži v Prešove: zoznamka bez zbytočného vystavovania',
      metaTitle: 'Gay zoznamka Prešov – kto je blízko',
      description:
        'Zoznamka pre gay, bi a queer mužov v Prešove a na Šariši. Ľudia v okolí podľa vzdialenosti, bez presnej polohy a s možnosťou úplne skryť, kde si.',
      intro: [
        'Prešov je tretie najväčšie mesto na Slovensku, no atmosféru má skôr komornú. Univerzita sem ťahá mladých z celého Šariša, mnohí však cez víkend miznú domov do dedín, kde sa o súkromí nediskutuje – jednoducho sa ho drží. Kto je gay alebo bi, často žije dva životy naraz: jeden v meste, druhý doma pri rodine.',
        'Pre takýto život je dôležité, aby zoznamka nevyzvonila viac, než chceš. Yorky ti ukáže mužov z mesta aj zo širšieho okolia, vrátane Košíc, ale vždy len ako pásmo vzdialenosti. Ikona na ploche je neutrálne „Y“, nie dúha, takže telefón položený na stole nič neprezradí.',
      ],
      gridExample:
        'Zo Sídliska III do centra je to v Yorky zhruba 2 km, zo Solivaru o čosi viac. Ak niekto býva v obci za mestom, uvidíš napríklad 8 km – ktorá obec to je, z aplikácie nevyčítaš.',
      faq: [
        {
          question: 'Je v Prešove dosť ľudí, alebo uvidím hlavne Košice?',
          answer:
            'Profily sú zoradené od najbližších, takže najprv vidíš Prešov a okolie. Košice sú asi 35 km ďaleko a objavia sa ďalej v zozname – užitočné, ak ti nevadí sadnúť na vlak.',
        },
        {
          question: 'Bývam na dedine pri Prešove. Nebude to podľa vzdialenosti jasné, kto som?',
          answer:
            'Preto Yorky ukazuje mimo mesta len pásma po kilometroch a nad 10 km po piatich. Ak by aj to bolo príliš, vzdialenosť si úplne skryješ a v okolí budeš bez nej.',
        },
        {
          question: 'Prídu mi upozornenia, ktoré si niekto prečíta na zamknutom telefóne?',
          answer:
            'Upozornenie povie iba „Máš novú správu.“ – bez mena, fotky aj textu. Čo ti kto napísal, uvidíš až po otvorení aplikácie.',
        },
      ],
    },
    cs: {
      name: 'Prešov',
      title: 'Gay a bi muži v Prešově: seznamka bez zbytečného vystavování',
      metaTitle: 'Gay seznamka Prešov – kdo je blízko',
      description:
        'Seznamka pro gay, bi a queer muže v Prešově a na Šariši. Lidé v okolí podle vzdálenosti, bez přesné polohy a s možností úplně skrýt, kde jsi.',
      intro: [
        'Prešov je třetí největší město na Slovensku, ale atmosféru má spíš komorní. Univerzita sem táhne mladé z celého Šariše, mnozí ale o víkendu mizí domů na vesnice, kde se o soukromí nediskutuje – prostě se drží. Kdo je gay nebo bi, často žije dva životy zároveň: jeden ve městě, druhý doma u rodiny.',
        'Pro takový život je důležité, aby seznamka nevykecala víc, než chceš. Yorky ti ukáže muže z města i ze širšího okolí včetně Košic, ale vždy jen jako pásmo vzdálenosti. Ikona na ploše je neutrální „Y“, ne duha, takže telefon položený na stole nic neprozradí.',
      ],
      gridExample:
        'Ze Sídliska III do centra je to v Yorky zhruba 2 km, ze Solivaru o něco víc. Když někdo bydlí ve vesnici za městem, uvidíš třeba 8 km – o kterou obec jde, z aplikace nevyčteš.',
      faq: [
        {
          question: 'Je v Prešově dost lidí, nebo uvidím hlavně Košice?',
          answer:
            'Profily jsou seřazené od nejbližších, takže nejdřív vidíš Prešov a okolí. Košice jsou asi 35 km daleko a objeví se dál v seznamu – hodí se, pokud ti nevadí sednout na vlak.',
        },
        {
          question: 'Bydlím na vesnici u Prešova. Nebude podle vzdálenosti jasné, kdo jsem?',
          answer:
            'Proto Yorky mimo město ukazuje jen pásma po kilometrech a nad 10 km po pěti. Pokud by i to bylo moc, vzdálenost úplně skryješ a v okolí budeš bez ní.',
        },
        {
          question: 'Přijdou mi upozornění, která si někdo přečte na zamčeném telefonu?',
          answer:
            'Upozornění řekne jen „Máš novou zprávu.“ – bez jména, fotky i textu. Co ti kdo napsal, uvidíš až po otevření aplikace.',
        },
      ],
    },
  },
};
