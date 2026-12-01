import type { City } from '@/features/cities/types';

export const kosice: City = {
  slug: 'kosice',
  country: 'sk',
  nearby: ['presov', 'banska-bystrica'],
  guide: ['photos-location', 'first-date'],
  texts: {
    sk: {
      name: 'Košice',
      title: 'Zoznamka pre gay a bi mužov v Košiciach',
      metaTitle: 'Gay zoznamka Košice – muži v okolí',
      description:
        'Gay, bi a queer muži v Košiciach a okolí na jednom mieste. Vidíš, kto je blízko od Terasy po Nad jazerom, no presnú polohu nikto nedostane.',
      intro: [
        'Košice majú dve tváre: živú Hlavnú ulicu s terasami a sídliská, kde sused vie, kedy chodíš domov. Technika, univerzita aj lekárska fakulta sem každý rok privedú tisíce nových ľudí, takže okruh, z ktorého sa dá vyberať, je na východ prekvapivo široký. Mnohí z nich tu po škole zostanú a hľadajú niečo viac než len rýchle rande.',
        'Zároveň je to mesto, kde sa ľudia poznajú cez tri kolená. Preto Yorky nepočíta s tým, že každý chce byť viditeľný. Ukáže ti mužov v okolí, ale namiesto polohy vidíš iba približné pásmo – a ak nechceš, nevidí ani to nikto o tebe.',
      ],
      gridExample:
        'Z Terasy do centra ti Yorky ukáže zhruba 2 km, zo sídliska Nad jazerom na Hlavnú okolo 5 km. Koho máš „pod 1 km“, môže byť v tvojej štvrti, no konkrétny dom z toho nezistí nikto.',
      faq: [
        {
          question: 'Uvidím aj ľudí z Prešova alebo z okolitých obcí?',
          answer:
            'Áno. Okolie radí profily od najbližších, takže po Košičanoch prídu na rad ľudia z okolia a z Prešova, ktorý je asi 35 km ďaleko. Pásmo nad 10 km sa zobrazuje po 5 km.',
        },
        {
          question: 'Študujem v Košiciach, ale domov chodím na víkendy. Ako to funguje?',
          answer:
            'Yorky berie polohu iba z miesta, kde aplikáciu práve otvoríš. Cez týždeň ťa uvidia ľudia v Košiciach, cez víkend tí doma – a vzdialenosť si kedykoľvek môžeš skryť.',
        },
        {
          question: 'Čo ak ma spozná niekto z rodiny alebo z práce?',
          answer:
            'Profil môže byť bez tváre a fotky tváre môžeš mať v súkromnom albume, ktorý odomkneš iba vybraným ľuďom. Kto ťa obťažuje, toho zablokuješ – a navzájom sa prestanete vidieť.',
        },
      ],
    },
    cs: {
      name: 'Košice',
      title: 'Seznamka pro gay a bi muže v Košicích',
      metaTitle: 'Gay seznamka Košice – muži v okolí',
      description:
        'Gay, bi a queer muži v Košicích a okolí na jednom místě. Vidíš, kdo je blízko od Terasy po Nad jazerom, ale přesnou polohu nikdo nedostane.',
      intro: [
        'Košice mají dvě tváře: živou Hlavní ulici s terasami a sídliště, kde soused ví, kdy chodíš domů. Technika, univerzita i lékařská fakulta sem každý rok přivedou tisíce nových lidí, takže okruh, ze kterého se dá vybírat, je na východ Slovenska překvapivě široký. Mnozí tu po škole zůstanou a hledají víc než jen rychlé rande.',
        'Zároveň je to město, kde se lidé znají přes tři kolena. Proto Yorky nepočítá s tím, že každý chce být vidět. Ukáže ti muže v okolí, ale místo polohy vidíš jen přibližné pásmo – a pokud nechceš, nevidí ani to nikdo o tobě.',
      ],
      gridExample:
        'Z Terasy do centra ti Yorky ukáže zhruba 2 km, ze sídliště Nad jazerom na Hlavní kolem 5 km. Koho máš „pod 1 km“, může být ve tvé čtvrti, ale konkrétní dům z toho nikdo nezjistí.',
      faq: [
        {
          question: 'Uvidím i lidi z Prešova nebo z okolních obcí?',
          answer:
            'Ano. Okolí řadí profily od nejbližších, takže po Košičanech přijdou na řadu lidé z okolí a z Prešova, který je asi 35 km daleko. Pásmo nad 10 km se zobrazuje po 5 km.',
        },
        {
          question: 'Studuju v Košicích, ale domů jezdím na víkendy. Jak to funguje?',
          answer:
            'Yorky bere polohu jen z místa, kde aplikaci právě otevřeš. Přes týden tě uvidí lidé v Košicích, o víkendu ti doma – a vzdálenost si můžeš kdykoli skrýt.',
        },
        {
          question: 'Co když mě pozná někdo z rodiny nebo z práce?',
          answer:
            'Profil může být bez obličeje a fotky obličeje můžeš mít v soukromém albu, které odemkneš jen vybraným lidem. Kdo tě obtěžuje, toho zablokuješ – a navzájem se přestanete vidět.',
        },
      ],
    },
  },
};
