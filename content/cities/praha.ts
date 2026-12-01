import type { City } from '@/features/cities/types';

export const praha: City = {
  slug: 'praha',
  country: 'cz',
  nearby: ['plzen', 'brno', 'olomouc'],
  guide: ['alternative', 'photos-location'],
  texts: {
    sk: {
      name: 'Praha',
      title: 'Praha: zoznamka pre gay a bi mužov, ktorá nestráca prehľad',
      metaTitle: 'Gay zoznamka Praha – muži v okolí',
      description:
        'Gay, bi a queer muži v Prahe – Slováci aj Česi. Okolie podľa vzdialenosti od Karlína po Smíchov, bez presnej polohy, po slovensky aj po česky.',
      intro: [
        'Praha je pre veľa Slovákov prvé veľké mesto, kde môžu byť sami sebou: štúdium, prvá práca, prvý byt so spolubývajúcimi. Prague Pride každé leto zaplní centrum, Vinohrady majú povesť priateľskej štvrte a ľudí z celého sveta je tu toľko, že v zozname okolia sa ľahko stratíš.',
        'Yorky je tu pre tých, ktorí chcú v tom dave nájsť niekoho blízko – v jazyku, ktorým hovoria doma. Aplikácia je po slovensky aj po česky, okolie radí ľudí podľa pásma vzdialenosti a tvoju presnú polohu nedostane nikto. Ani vo veľkom meste nie je dôvod prezrádzať, na ktorom poschodí bývaš.',
      ],
      gridExample:
        'Z Karlína na Smíchov ti Yorky ukáže okolo 4 km, z Jižního Mesta do centra skôr 10 km. Kto je „pod 1 km“, je v tvojej štvrti – ktorý dom, to sa nedozvie nikto.',
      faq: [
        {
          question: 'Je Yorky v Prahe aj pre Slovákov?',
          answer:
            'Áno. Jazyk si nastavíš podľa seba a komunita je československá – v Prahe uvidíš Čechov aj Slovákov, ktorí tu študujú alebo pracujú.',
        },
        {
          question: 'Koľko stojí Yorky?',
          answer:
            'Základ nestojí nič: založíš si profil, prezeráš okolie, píšeš a filtruješ bez platenia. Za prémium získaš napríklad inkognito. Dáta nepredávame a reklamy neukazujeme.',
        },
        {
          question: 'Uvidím počas Prague Pride ľudí, ktorí prišli z iných miest?',
          answer:
            'Áno, okolie ukazuje každého, kto je práve blízko a má Yorky otvorené. Keď sa vrátia domov, zmiznú z tvojho okolia a ty z ich.',
        },
        {
          question: 'Ako sa chrániť pred falošnými profilmi?',
          answer:
            'Pred stretnutím pomôže krátky videohovor a stretnutie na verejnom mieste. Podozrivý profil nahlásiš priamo v aplikácii a zablokuješ ho jedným ťuknutím.',
        },
      ],
    },
    cs: {
      name: 'Praha',
      title: 'Gay seznamka Praha: muži v okolí bez přesné polohy',
      metaTitle: 'Gay seznamka Praha – lidé v okolí',
      description:
        'Seznamka pro gay, bi a queer muže v Praze. Okolí podle vzdálenosti od Karlína po Smíchov, bez přesné polohy, s neutrální ikonou a bez reklam.',
      intro: [
        'Praha je pro spoustu kluků z celé republiky – a ze Slovenska – první velké město, kde můžou být sami sebou: studium, první práce, první byt se spolubydlícími. Prague Pride každé léto zaplní centrum, Vinohrady mají pověst přátelské čtvrti a lidí z celého světa je tu tolik, že se v seznamu okolí snadno ztratíš.',
        'Yorky je tu pro ty, kdo chtějí v tom davu najít někoho blízko – v jazyce, kterým mluví doma. Aplikace je česky i slovensky, okolí řadí lidi podle pásma vzdálenosti a tvou přesnou polohu nedostane nikdo. Ani ve velkém městě není důvod prozrazovat, ve kterém patře bydlíš.',
      ],
      gridExample:
        'Z Karlína na Smíchov ti Yorky ukáže kolem 4 km, z Jižního Města do centra spíš 10 km. Kdo je „pod 1 km“, je ve tvé čtvrti – který dům, to se nedozví nikdo.',
      faq: [
        {
          question: 'Kolik Yorky stojí?',
          answer:
            'Základ nestojí nic: založíš si profil, procházíš okolí, píšeš a filtruješ bez placení. Za prémium získáš třeba inkognito. Data neprodáváme a reklamy neukazujeme.',
        },
        {
          question: 'Je Yorky i pro Slováky, kteří žijí v Praze?',
          answer:
            'Ano. Jazyk si nastavíš podle sebe a komunita je česko-slovenská – v Praze uvidíš Čechy i Slováky, kteří tu studují nebo pracují.',
        },
        {
          question: 'Uvidím během Prague Pride lidi, kteří přijeli odjinud?',
          answer:
            'Ano, okolí ukazuje každého, kdo je zrovna poblíž a má Yorky otevřené. Až se vrátí domů, zmizí z tvého okolí a ty z jejich.',
        },
        {
          question: 'Jak se chránit před falešnými profily?',
          answer:
            'Před schůzkou pomůže krátký videohovor a setkání na veřejném místě. Podezřelý profil nahlásíš přímo v aplikaci a zablokuješ ho jedním ťuknutím.',
        },
      ],
    },
  },
};
