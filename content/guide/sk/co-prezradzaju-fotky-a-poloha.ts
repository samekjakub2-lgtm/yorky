import type { ArticleText } from '@/features/guide/types';

export const photosLocationSk: ArticleText = {
  slug: 'co-prezradzaju-fotky-a-poloha',
  title: 'Čo o tebe prezrádzajú fotky a poloha v zoznamkách',
  description:
    'EXIF údaje vo fotkách, pozadie, ktoré spozná sused, a triangulácia z presnej vzdialenosti. Ako fungujú a čo s nimi urobiť – v telefóne aj v Yorky.',
  body: `
Na zoznamke ukazuješ cudzím ľuďom viac, než si myslíš. Nie preto, že by si napísal niečo nerozumné, ale preto, že telefón a aplikácie pribaľujú k tvojim fotkám a k vzdialenosti informácie, ktoré nie sú na prvý pohľad vidieť. Pre väčšinu ľudí je to len technická zaujímavosť. Pre niekoho, kto nie je navonok, alebo kto žije v menšom meste, je to rozdiel medzi diskrétnosťou a nechceným outingom.

Poďme si prejsť tri najčastejšie úniky a čo s nimi.

## 1. EXIF: neviditeľný štítok na každej fotke

Keď odfotíš fotku, telefón do súboru zapíše takzvané EXIF údaje: dátum a čas, model telefónu, nastavenia fotoaparátu a – ak to máš zapnuté – **presné GPS súradnice**. Pri fotke z obývačky to môže byť doslova tvoja adresa s presnosťou na pár metrov.

Mnohé veľké aplikácie tieto údaje pri nahrávaní odstraňujú. Nie všetky a nie vždy: keď fotku pošleš ako *súbor* (e-mailom, cez cloud alebo „v plnej kvalite“ v niektorých messengeroch), EXIF ide spolu s ňou. A ten, kto ju dostane, si súradnice zobrazí v bežnom prehliadači fotiek.

Čo môžeš urobiť hneď:

- **Vypni ukladanie polohy vo fotoaparáte.** Na iPhone v *Nastavenia → Súkromie a bezpečnosť → Polohové služby → Fotoaparát* zvoľ *Nikdy*. Na Androide to býva priamo v nastaveniach aplikácie Fotoaparát (napríklad *Uložiť polohu* alebo *Značky polohy*).
- **Staré fotky** s polohou môžeš pred odoslaním prefotiť snímkou obrazovky – tá GPS neobsahuje.
- **Neposielaj fotky ako súbory** ľuďom, ktorých nepoznáš.

> V Yorky sa každá fotka pred nahraním prekreslí priamo v tvojom telefóne a uloží nanovo ako JPEG alebo WebP. EXIF, GPS ani model telefónu sa tak na server vôbec nedostanú.

## 2. Pozadie a „toto miesto poznám“

Aj fotka bez jediného bajtu metadát vie veľa prezradiť. Výhľad z okna na konkrétnu vežu, logo firmy na tričku, odraz v zrkadle, poznávacia značka auta, plagát na stene, ktorý majú iba v jednom podniku. Človek z tvojho mesta to spozná za sekundu.

Druhý problém sú **rovnaké fotky na viacerých miestach**. Ak máš na zoznamke tú istú fotku ako na Instagrame alebo LinkedIne, spätné vyhľadávanie obrázkov ťa nájde s menom a zamestnávateľom. Rovnako ako rovnaká prezývka všade.

- Na zoznamku používaj **fotky, ktoré nie sú inde verejne**.
- Pred nahraním **orež alebo rozmaž pozadie**, ak je v ňom niečo rozpoznateľné.
- Ak nechceš ukazovať tvár verejne, daj ju do **súkromného albumu** a odomkni ho len tomu, komu chceš.

## 3. Triangulácia: keď vzdialenosť prezradí adresu

Toto je najmenej známy a najzákernejší únik. Aplikácia ti ukáže, že niekto je „1,27 km“ od teba. Znie to nevinne. Lenže keď sa útočník posunie o pár stoviek metrov a zmeria vzdialenosť znova – a potom ešte raz z tretieho miesta – tri kružnice sa pretnú v jednom bode. Tam býva človek, ktorého hľadá. Nemusí ani chodiť: stačí mu podvrhnúť aplikácii falošnú polohu.

Volá sa to **triangulácia** (presnejšie trilaterácia) a bezpečnostní výskumníci ju v minulosti opakovane predviedli na viacerých známych gay aplikáciách – niekedy s presnosťou na pár metrov. Riziko nezmizne ani vtedy, keď aplikácia čísla zaokrúhľuje, ak sa dá meranie donekonečna opakovať alebo ak poradie profilov prezrádza presnú vzdialenosť.

Čo pomáha na tvojej strane:

- Ak to aplikácia umožňuje, **skry vzdialenosť**.
- Nechoď do zoznamky doma, ak máš obavy – otvor ju napríklad v práci či v centre.
- Daj si pozor na aplikácie, ktoré ukazujú vzdialenosť na desatiny alebo v metroch.

## Ako to rieši Yorky

Yorky sme stavali s tým, že orientácia je citlivý údaj a únik polohy môže niekoho reálne ohroziť. Konkrétne:

1. **Telefón polohu zaokrúhli** ešte pred odoslaním a nikde ju neukladá. Polohu zisťujeme iba vtedy, keď máš aplikáciu otvorenú.
2. **Server ju uloží na mriežku s okami asi 500 metrov** – do tabuľky, ktorú žiadna aplikácia ani iný používateľ nevie prečítať.
3. **Vzdialenosť počíta iba server** a ostatným ukáže len pásmo: menej ako 1 km, potom po celých kilometroch do 10 km a ďalej po 5 km. Žiadne desatinné čísla, žiadne metre.
4. **Profily sú zoradené podľa pásma**, nie podľa presnej vzdialenosti, a počet aktualizácií polohy aj prehliadaní je obmedzený. Opakované meranie tak nič nové neprezradí.
5. **Vzdialenosť si môžeš úplne skryť** a s prémiom používať aj inkognito.
6. **Fotky sú v súkromnom úložisku** a otvárajú sa len cez dočasné odkazy, ktoré po pár minútach prestanú fungovať. Fotky v chate sú rozmazané, kým ich príjemca sám neodkryje.

Ako presne funguje mriežka, si môžeš pozrieť aj na stránkach miest, napríklad pre [Bratislavu](/mesta/bratislava) alebo [Brno](/mesta/brno).

## Krátky záver

Nemusíš sa báť každej fotky. Stačí pár návykov: poloha vo fotoaparáte vypnutá, fotky, ktoré nie sú inde verejne, pozadie bez stôp a aplikácia, ktorá s tvojou polohou zaobchádza ako s niečím, čo patrí iba tebe. Ostatné je už o tom, s kým si chceš písať.
`,
};
