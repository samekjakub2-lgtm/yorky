import type { City } from '@/features/cities/types';

export const nitra: City = {
  slug: 'nitra',
  country: 'sk',
  nearby: ['trnava', 'bratislava', 'banska-bystrica'],
  guide: ['photos-location', 'first-date'],
  texts: {
    sk: {
      name: 'Nitra',
      title: 'Nitra pod Zoborom: zoznamka pre gay, bi a queer mužov',
      metaTitle: 'Gay zoznamka Nitra – ľudia v okolí',
      description:
        'Muži z Nitry a okolia, ktorí hľadajú rande, kamarátstvo alebo vzťah. Yorky ukáže, kto je blízko, a tvoju presnú polohu si nechá pre seba.',
      intro: [
        'Nitra je mesto dvoch univerzít a jednej veľkej fabriky. Cez semester ju zaplnia študenti z celého západu, cez týždeň ľudia na zmenách v priemyselných parkoch a cez víkend tí, čo sa vracajú z Bratislavy domov. Kto tu nie je navonok, rieši najmä jedno: aby si ho nikto nespojil s profilom na zoznamke.',
        'Yorky ti ukáže mužov z Klokočiny, Chrenovej aj z dedín okolo Zobora, ale presnú polohu nedostane nikto – ani my ju nemáme uloženú presnejšie než na zhruba pol kilometra. Fotky pred nahraním zbavíme metadát a ikona na ploche nič neprezradí.',
      ],
      gridExample:
        'Z Klokočiny do Chrenovej ti Yorky ukáže okolo 3 km. Ak je niekto „pod 1 km“, je v tvojom okolí – ale či je to ten istý blok, z toho nezistíš ty ani nikto iný.',
      faq: [
        {
          question: 'Študujem v Nitre na intráku. Nevidí ma celý internát?',
          answer:
            'Ľudia z internátu ťa uvidia v pásme „< 1 km“, rovnako ako polovicu štvrte – kto presne si, z toho nezistia. Ak chceš istotu, skry vzdialenosť alebo daj fotku tváre do súkromného albumu.',
        },
        {
          question: 'Uvidím aj ľudí z Bratislavy?',
          answer:
            'Áno, Bratislava je asi 90 km ďaleko a objaví sa ďalej v zozname okolia. Kto ťa zaujme, tomu môžeš napísať aj bez vzájomného like.',
        },
        {
          question: 'Ako zistím, či je niekto skutočný?',
          answer:
            'Pred stretnutím pomáha krátky videohovor a fotky, ktoré k sebe sedia. Viac praktických tipov nájdeš v našom checkliste pre bezpečné prvé stretnutie.',
        },
      ],
    },
    cs: {
      name: 'Nitra',
      title: 'Nitra pod Zoborem: seznamka pro gay, bi a queer muže',
      metaTitle: 'Gay seznamka Nitra – lidé v okolí',
      description:
        'Muži z Nitry a okolí, kteří hledají rande, kamarádství nebo vztah. Yorky ukáže, kdo je blízko, a tvou přesnou polohu si nechá pro sebe.',
      intro: [
        'Nitra je město dvou univerzit a jedné velké továrny. Přes semestr ji zaplní studenti z celého západu Slovenska, přes týden lidé na směnách v průmyslových parcích a o víkendu ti, kdo se vracejí z Bratislavy domů. Kdo tu není venku, řeší hlavně jedno: aby si ho nikdo nespojil s profilem na seznamce.',
        'Yorky ti ukáže muže z Klokočiny, Chrenové i z vesnic kolem Zoboru, ale přesnou polohu nedostane nikdo – ani my ji nemáme uloženou přesněji než na zhruba půl kilometru. Fotky před nahráním zbavíme metadat a ikona na ploše nic neprozradí.',
      ],
      gridExample:
        'Z Klokočiny do Chrenové ti Yorky ukáže kolem 3 km. Když je někdo „pod 1 km“, je ve tvém okolí – ale jestli je to stejný blok, z toho nezjistíš ty ani nikdo jiný.',
      faq: [
        {
          question: 'Studuju v Nitře a bydlím na koleji. Nevidí mě celá kolej?',
          answer:
            'Lidé z koleje tě uvidí v pásmu „< 1 km“, stejně jako půlku čtvrti – kdo přesně jsi, z toho nezjistí. Pokud chceš jistotu, skryj vzdálenost nebo dej fotku obličeje do soukromého alba.',
        },
        {
          question: 'Uvidím i lidi z Bratislavy?',
          answer:
            'Ano, Bratislava je asi 90 km daleko a objeví se dál v seznamu okolí. Komu chceš, tomu můžeš napsat i bez vzájemného like.',
        },
        {
          question: 'Jak poznám, že je někdo skutečný?',
          answer:
            'Před schůzkou pomáhá krátký videohovor a fotky, které k sobě sedí. Víc praktických tipů najdeš v našem checklistu pro bezpečnou první schůzku.',
        },
      ],
    },
  },
};
