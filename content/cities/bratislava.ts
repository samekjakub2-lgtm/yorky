import type { City } from '@/features/cities/types';

export const bratislava: City = {
  slug: 'bratislava',
  country: 'sk',
  nearby: ['trnava', 'nitra', 'brno'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Bratislava',
      title: 'Gay zoznamka v Bratislave: ľudia z okolia, diskrétne',
      metaTitle: 'Gay zoznamka Bratislava – ľudia v okolí',
      description:
        'Zoznamka pre gay, bi a queer mužov v Bratislave. Uvidíš, kto je blízko – od Petržalky po Raču – bez presnej polohy, s neutrálnou ikonou a bez reklám.',
      intro: [
        'Bratislava je malá veľkomesto: študenti z celého Slovenska, ľudia, ktorí sem dochádzajú z Trnavy či Senca, expati z firiem a k tomu Viedeň na skok. Kto tu hľadá rande, kamaráta alebo len niekoho na pivo, často rieši dve veci naraz – aby to bolo jednoduché a aby ho nevidel pol kancelárie.',
        'Yorky ti ukáže mužov v okolí podľa vzdialenosti, no nikomu neprezradí, v ktorom paneláku či na ktorej ulici sedíš. Každé leto mesto ožije s Dúhovým PRIDE, zvyšok roka sa však väčšina zoznamovania odohráva v telefóne – a práve tam má zmysel trvať na súkromí.',
      ],
      gridExample:
        'Ak si v Starom Meste a niekto je v Petržalke, uvidíš napríklad „3 km“ – nie most, nie ulicu, nie číslo vchodu. Z Dúbravky do Ružinova to bude skôr 7 až 8 km.',
      faq: [
        {
          question: 'Uvidím v Yorky aj ľudí z Viedne alebo z Hainburgu?',
          answer:
            'Okolie nepozná hranice: ak niekto za hranicou používa Yorky, ukáže sa ti podľa pásma vzdialenosti. Aplikácia je po slovensky a česky, takže väčšina ľudí bude zo Slovenska a Česka.',
        },
        {
          question: 'V Bratislave každý pozná každého. Ako zostať nenápadný?',
          answer:
            'Vzdialenosť si môžeš úplne skryť, fotku tváre dať do súkromného albumu a online stav vypnúť. Ikona aplikácie na ploche je neutrálne „Y“ a upozornenia neobsahujú meno ani text správy.',
        },
        {
          question: 'Je Yorky v Bratislave zadarmo?',
          answer:
            'Registrácia, okolie, chat aj filtre sú zadarmo. Prémium pridáva napríklad inkognito režim. Reklamy v aplikácii nie sú.',
        },
        {
          question: 'Musím mať zapnutú polohu, aj keď som len v práci?',
          answer:
            'Polohu zisťujeme iba vtedy, keď máš Yorky otvorené, a hneď ju zaokrúhlime. Keď aplikáciu zavrieš, poloha sa ďalej nesleduje.',
        },
      ],
    },
    cs: {
      name: 'Bratislava',
      title: 'Gay seznamka v Bratislavě: lidé z okolí, diskrétně',
      metaTitle: 'Gay seznamka Bratislava – lidé v okolí',
      description:
        'Seznamka pro gay, bi a queer muže v Bratislavě. Uvidíš, kdo je blízko – od Petržalky po Raču – bez přesné polohy, s neutrální ikonou a bez reklam.',
      intro: [
        'Bratislava je takové malé velkoměsto: studenti z celého Slovenska, lidé, kteří sem dojíždějí z Trnavy nebo Sence, expati z mezinárodních firem a Vídeň kousek za humny. Kdo tu hledá rande, kamaráda nebo jen někoho na pivo, často chce dvě věci zároveň – aby to bylo jednoduché a aby o tom nevěděla půlka kanceláře.',
        'Yorky ti ukáže muže v okolí podle vzdálenosti, ale nikomu neprozradí, ve kterém paneláku nebo ulici zrovna jsi. Každé léto město rozzáří Dúhový PRIDE, zbytek roku se ale většina seznamování odehrává v telefonu – a právě tam dává smysl trvat na soukromí.',
      ],
      gridExample:
        'Když jsi ve Starém Městě a někdo v Petržalce, uvidíš třeba „3 km“ – ne most, ne ulici, ne číslo vchodu. Z Dúbravky do Ružinova to vyjde spíš na 7 až 8 km.',
      faq: [
        {
          question: 'Uvidím v Yorky i lidi z Vídně nebo z Hainburgu?',
          answer:
            'Okolí nezná hranice: pokud někdo za hranicí používá Yorky, objeví se ti podle pásma vzdálenosti. Aplikace je slovensky a česky, takže většina lidí bude ze Slovenska a z Česka.',
        },
        {
          question: 'V Bratislavě se zná každý s každým. Jak zůstat nenápadný?',
          answer:
            'Vzdálenost si můžeš úplně skrýt, fotku obličeje dát do soukromého alba a vypnout online stav. Ikona aplikace na ploše je neutrální „Y“ a upozornění neobsahují jméno ani text zprávy.',
        },
        {
          question: 'Je Yorky v Bratislavě zdarma?',
          answer:
            'Registrace, okolí, chat i filtry jsou zdarma. Prémium přidává třeba režim inkognito. Reklamy v aplikaci nejsou.',
        },
        {
          question: 'Musím mít zapnutou polohu, i když jsem jen v práci?',
          answer:
            'Polohu zjišťujeme jen ve chvíli, kdy máš Yorky otevřené, a hned ji zaokrouhlíme. Když aplikaci zavřeš, poloha se dál nesleduje.',
        },
      ],
    },
  },
};
