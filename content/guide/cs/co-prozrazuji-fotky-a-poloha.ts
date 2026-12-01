import type { ArticleText } from '@/features/guide/types';

export const photosLocationCs: ArticleText = {
  slug: 'co-prozrazuji-fotky-a-poloha',
  title: 'Co o tobě prozrazují fotky a poloha na seznamkách',
  description:
    'EXIF údaje ve fotkách, pozadí, které pozná soused, a triangulace z přesné vzdálenosti. Jak fungují a co s nimi dělat – v telefonu i v Yorky.',
  body: `
Na seznamce ukazuješ cizím lidem víc, než si myslíš. Ne proto, že bys napsal něco nerozumného, ale proto, že telefon a aplikace přibalují k tvým fotkám a ke vzdálenosti informace, které na první pohled nejsou vidět. Pro většinu lidí je to jen technická zajímavost. Pro někoho, kdo není venku nebo žije v menším městě, je to rozdíl mezi diskrétností a nechtěným outingem.

Projděme si tři nejčastější úniky a co s nimi.

## 1. EXIF: neviditelný štítek na každé fotce

Když vyfotíš fotku, telefon do souboru zapíše takzvané EXIF údaje: datum a čas, model telefonu, nastavení foťáku a – pokud to máš zapnuté – **přesné GPS souřadnice**. U fotky z obýváku to může být doslova tvoje adresa s přesností na pár metrů.

Řada velkých aplikací tyhle údaje při nahrávání odstraňuje. Ne všechny a ne vždy: když fotku pošleš jako *soubor* (e-mailem, přes cloud nebo „v plné kvalitě“ v některých messengerech), EXIF jde s ní. A kdo ji dostane, zobrazí si souřadnice v běžném prohlížeči fotek.

Co můžeš udělat hned:

- **Vypni ukládání polohy ve fotoaparátu.** Na iPhonu v *Nastavení → Soukromí a zabezpečení → Polohové služby → Fotoaparát* zvol *Nikdy*. Na Androidu to bývá přímo v nastavení aplikace Fotoaparát (třeba *Uložit polohu* nebo *Značky polohy*).
- **Starší fotky** s polohou můžeš před odesláním přefotit snímkem obrazovky – ten GPS neobsahuje.
- **Neposílej fotky jako soubory** lidem, které neznáš.

> V Yorky se každá fotka před nahráním překreslí přímo v tvém telefonu a uloží znovu jako JPEG nebo WebP. EXIF, GPS ani model telefonu se tak na server vůbec nedostanou.

## 2. Pozadí a „tohle místo znám“

I fotka bez jediného bajtu metadat toho umí hodně prozradit. Výhled z okna na konkrétní věž, logo firmy na tričku, odraz v zrcadle, SPZ auta, plakát na zdi, který visí jen v jednom podniku. Člověk z tvého města to pozná za vteřinu.

Druhý problém jsou **stejné fotky na více místech**. Když máš na seznamce stejnou fotku jako na Instagramu nebo LinkedInu, zpětné vyhledávání obrázků tě najde i se jménem a zaměstnavatelem. Stejně jako stejná přezdívka všude.

- Na seznamku používej **fotky, které nejsou jinde veřejně**.
- Před nahráním **ořízni nebo rozmaž pozadí**, pokud je v něm něco poznatelného.
- Pokud nechceš ukazovat obličej veřejně, dej ho do **soukromého alba** a odemkni ho jen tomu, komu chceš.

## 3. Triangulace: když vzdálenost prozradí adresu

Tohle je nejméně známý a nejzákeřnější únik. Aplikace ti ukáže, že někdo je „1,27 km“ od tebe. Zní to nevinně. Jenže když se útočník posune o pár set metrů a změří vzdálenost znovu – a pak ještě jednou ze třetího místa – tři kružnice se protnou v jednom bodě. Tam bydlí člověk, kterého hledá. Nemusí ani chodit: stačí aplikaci podstrčit falešnou polohu.

Říká se tomu **triangulace** (přesněji trilaterace) a bezpečnostní výzkumníci ji v minulosti opakovaně předvedli na několika známých gay aplikacích – někdy s přesností na pár metrů. Riziko nezmizí ani tehdy, když aplikace čísla zaokrouhluje, pokud se dá měření donekonečna opakovat nebo pokud pořadí profilů prozrazuje přesnou vzdálenost.

Co pomáhá na tvé straně:

- Pokud to aplikace umožňuje, **skryj vzdálenost**.
- Když máš obavy, neotvírej seznamku doma – třeba v práci nebo v centru.
- Dej si pozor na aplikace, které ukazují vzdálenost na desetiny nebo v metrech.

## Jak to řeší Yorky

Yorky jsme stavěli s tím, že orientace je citlivý údaj a únik polohy může někoho reálně ohrozit. Konkrétně:

1. **Telefon polohu zaokrouhlí** ještě před odesláním a nikde ji neukládá. Polohu zjišťujeme jen tehdy, když máš aplikaci otevřenou.
2. **Server ji uloží na mřížku s oky asi 500 metrů** – do tabulky, kterou žádná aplikace ani jiný uživatel nepřečte.
3. **Vzdálenost počítá jen server** a ostatním ukáže pouze pásmo: méně než 1 km, pak po celých kilometrech do 10 km a dál po 5 km. Žádná desetinná čísla, žádné metry.
4. **Profily jsou seřazené podle pásma**, ne podle přesné vzdálenosti, a počet aktualizací polohy i procházení je omezený. Opakované měření tak nic nového neprozradí.
5. **Vzdálenost si můžeš úplně skrýt** a s prémiem používat i inkognito.
6. **Fotky jsou v soukromém úložišti** a otevírají se jen přes dočasné odkazy, které po pár minutách přestanou fungovat. Fotky v chatu jsou rozmazané, dokud je příjemce sám neodkryje.

Jak přesně mřížka funguje, se můžeš podívat i na stránkách měst, třeba pro [Prahu](/cs/mesta/praha) nebo [Brno](/cs/mesta/brno).

## Krátce na závěr

Nemusíš se bát každé fotky. Stačí pár návyků: poloha ve fotoaparátu vypnutá, fotky, které nejsou jinde veřejně, pozadí bez stop a aplikace, která s tvou polohou zachází jako s něčím, co patří jen tobě. Zbytek je už o tom, s kým si chceš psát.
`,
};
