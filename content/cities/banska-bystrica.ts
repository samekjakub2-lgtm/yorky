import type { City } from '@/features/cities/types';

export const banskaBystrica: City = {
  slug: 'banska-bystrica',
  country: 'sk',
  nearby: ['zilina', 'nitra', 'kosice'],
  guide: ['first-date', 'photos-location'],
  texts: {
    sk: {
      name: 'Banská Bystrica',
      title: 'Gay zoznamka v Banskej Bystrici a na strednom Slovensku',
      metaTitle: 'Gay zoznamka Banská Bystrica',
      description:
        'Zoznamka pre gay, bi a queer mužov v Banskej Bystrici, vo Zvolene a okolí. Vidíš, kto je blízko, no nikto nezistí, na ktorom sídlisku bývaš.',
      intro: [
        'Banská Bystrica je srdce stredného Slovenska – univerzitné mesto pod horami, kde sa za pár minút dostaneš z námestia SNP na Urpín a za pol hodiny do Zvolena. Študenti, ľudia z úradov a nemocníc aj tí, čo sa sem vrátili z Bratislavy za pokojnejším životom, tu tvoria pestrú, hoci nie veľmi hlasnú komunitu.',
        'Práve pre tú tichosť má zmysel zoznamka, ktorá ťa nevystavuje. Yorky ti ukáže mužov z Bystrice aj z celého regiónu Pohronia, ale tvoju polohu zaokrúhli na mriežku a ostatným dá vidieť iba pásmo. Kto chce byť úplne neviditeľný, prepne si inkognito.',
      ],
      gridExample:
        'Zo Sásovej do centra ukáže Yorky zhruba 4 km, z Fončordy na námestie okolo 2 km. Zvolen je od Bystrice asi 20 km, takže ľudia odtiaľ budú v pásme 20 km.',
      faq: [
        {
          question: 'Uvidím aj ľudí zo Zvolena a z Brezna?',
          answer:
            'Áno. Zoznam okolia ide od najbližších, takže po Bystrici nasleduje Zvolen (asi 20 km) a ďalšie mestá regiónu. Za hranicou 10 km sa vzdialenosť ukazuje po piatich kilometroch.',
        },
        {
          question: 'Čo je inkognito a potrebujem ho?',
          answer:
            'Inkognito je prémiová funkcia: v okolí ťa nikto neuvidí, tvoj profil si otvorí iba ten, komu si sám dal like, a pri prezeraní profilov nezanechávaš stopu. Väčšine stačí skryť vzdialenosť, čo je zadarmo.',
        },
        {
          question: 'Môžem si chatovať, aj keď sme sa navzájom nelajkli?',
          answer:
            'Áno, napísať môžeš komukoľvek z okolia. Ak ti niekto píše a nechceš, jedným ťuknutím ho zablokuješ a zmiznete si navzájom z očí.',
        },
      ],
    },
    cs: {
      name: 'Banská Bystrica',
      title: 'Gay seznamka v Banské Bystrici a na středním Slovensku',
      metaTitle: 'Gay seznamka Banská Bystrica',
      description:
        'Seznamka pro gay, bi a queer muže v Banské Bystrici, ve Zvolenu a okolí. Vidíš, kdo je blízko, ale nikdo nezjistí, na kterém sídlišti bydlíš.',
      intro: [
        'Banská Bystrica je srdce středního Slovenska – univerzitní město pod horami, kde se za pár minut dostaneš z náměstí SNP na Urpín a za půl hodiny do Zvolena. Studenti, lidé z úřadů a nemocnic i ti, kdo se sem vrátili z Bratislavy za klidnějším životem, tu tvoří pestrou, i když ne moc hlasitou komunitu.',
        'Právě kvůli té tichosti dává smysl seznamka, která tě nevystavuje. Yorky ti ukáže muže z Bystrice i z celého Pohroní, ale tvou polohu zaokrouhlí na mřížku a ostatním nechá vidět jen pásmo. Kdo chce být úplně neviditelný, přepne si inkognito.',
      ],
      gridExample:
        'Ze Sásové do centra ukáže Yorky zhruba 4 km, z Fončordy na náměstí kolem 2 km. Zvolen je od Bystrice asi 20 km, takže lidé odtamtud budou v pásmu 20 km.',
      faq: [
        {
          question: 'Uvidím i lidi ze Zvolena a z Brezna?',
          answer:
            'Ano. Seznam okolí jde od nejbližších, takže po Bystrici následuje Zvolen (asi 20 km) a další města regionu. Za hranicí 10 km se vzdálenost ukazuje po pěti kilometrech.',
        },
        {
          question: 'Co je inkognito a potřebuju ho?',
          answer:
            'Inkognito je prémiová funkce: v okolí tě nikdo neuvidí, tvůj profil si otevře jen ten, komu jsi sám dal like, a při prohlížení profilů nezanecháváš stopu. Většině stačí skrýt vzdálenost, což je zdarma.',
        },
        {
          question: 'Můžu si psát, i když jsme si navzájem nedali like?',
          answer:
            'Ano, napsat můžeš komukoli z okolí. Když ti někdo píše a nechceš, jedním ťuknutím ho zablokuješ a zmizíte si navzájem z očí.',
        },
      ],
    },
  },
};
