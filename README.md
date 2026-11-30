# Lee – interactieve installatie (verhaalprototype)

Interactieve installatie voor de expo over het vertrek van Arteveldehogeschool uit **campus Leeuwstraat**. De bezoeker scant een QR-code, en **zijn eigen gsm wordt een kaars**. Daarmee schijnt hij op een projectiemuur met vijf glasscherven: de herinneringen van het gebouw, Lee.

Dit prototype speelt het **volledige verhaal** van begin tot einde. De beelden zijn nog getekende placeholders: de echte illustraties kan je er later in zetten zonder code te veranderen (zie [Eigen beelden](#eigen-beelden)).

## Het verhaal in het kort

> _Vanavond gaat Leeuwstraat dicht. Steek een kaars aan voor Lee. Haar oudste herinneringen zijn gemaakt bij kaarslicht. Alleen in dat licht kan je ze terugzien._

Herinneringen zitten niet in muren, maar in wie ze beleeft. In elke kamer redt de bezoeker een herinnering, en elke herinnering is vollediger dan de vorige. Wat je in een kamer krijgt, heb je nodig in de volgende: je vlam krijgt er telkens een **laag** bij.

| # | Kamer | Zintuig | Wat je doet | Je vlam krijgt | Fysiek in de ruimte |
|---|---|---|---|---|---|
| 1 | **Kloostergang** (tutorial) | zicht | 4 wandkaarsen aansteken (tikken), op de geschilderde houders | **licht**: kan branden | – |
| 2 | **Klokkentoren** | gehoor | spinnenweb wegbranden (vasthouden), touw: vasthouden en je gsm naar beneden trekken | **tril**: trilt bij geluid | bel uit de box |
| 3 | **Slaapzaal** | tast | de rammelende grendel zoeken met je trillende vlam (tikken), luiken: vasthouden en opzij zwaaien | **buig**: buigt mee als je beweegt | waaier |
| 4 | **Kapel** | stem | je vlam stil op het glasraam houden. Lee spreekt voor het eerst | **kleur** + **stem**: jouw kleur, Lee spreekt via je vlam | koor |
| 5 | **Poort** (finale) | herkennen | vasthouden op de poort, dan de schakelaar in het klaslokaal van vandaag | – | **de echte lamp gaat aan** |

Daarna verschijnt het eindscherm op je gsm (_Dit was het eerste licht in Leeuwstraat. Nu is het het laatste. Neem het mee._) en kleurt **jouw stukje van het glasraam** in de kapel blijvend in jouw kleur.

**Spelregels die doorheen het hele verhaal gelden**

- **Individueel spelen, gedeelde ruimte.** Elke bezoeker speelt zijn eigen verhaal en doet elke kamer zelf. Anderen zijn een bonus, nooit een voorwaarde: met een tweede vlam in de kapel of op de poort gaat het sneller.
- **Te snel bewegen dooft je kaars.** Steek ze opnieuw aan door te tikken op de **godslamp** (het rode lampje in de gang, brandt altijd), een brandende kaars, of de vlam van een andere speler. Wat je vlam al kon, blijft.
- **Lee vergeet.** Kaarsen doven na 90 s, het web groeit terug, de luiken vallen dicht. Zo blijft elke kamer speelbaar voor wie erna komt.
- **Gedeelde feedback.** De bel, de wind en de lamp voelt iedereen in de ruimte, ook wie nog in de gang staat. Het glasraam in de kapel loopt over de dag vol met de kleuren van alle bezoekers.
- **Lee slaapt** als er 20 s niemand meer speelt. Dan blijft alleen het glasraam zachtjes zichtbaar.
- **Wegwijzer.** De scherf van de kamer waar je naartoe moet, heeft een zacht pulserende rand. Op je gsm staan altijd de kamer en je opdracht.
- Een volledige run duurt **±2 à 3 minuten**.

## Snel starten

Nodig: Node 18 of nieuwer.

```bash
npm install
npm start
```

1. **Projectie**: open `http://localhost:3000/display` op de laptop aan de projector. Druk **F** (volledig scherm) en **A** (geluid aan; browsers laten pas geluid toe na een toets of klik).
2. **Gsm**: heeft **https** nodig voor de bewegingssensoren. Het makkelijkst is een [server bij Render](#online-zetten-met-render-aanrader). Lokaal testen: start een tunnel (zie [HTTPS voor je gsm](#https-voor-je-gsm-en-meteen-testen-via-4g)). Open de projectie **lokaal** met de tunnel-url erachter, dan toont de QR-code de tunnel en reist de projectie zelf niet via Cloudflare (veel minder vertraging):
   `http://localhost:3000/display?join=https://iets-willekeurigs.trycloudflare.com`
3. **Fysieke effecten** (optioneel): `npm run fx` in een derde terminal (zie [Lamp, waaier en bel](#lamp-waaier-en-bel-fx-brug)).

**Testen zonder gsm**: open `http://localhost:3000/` in een tweede browservenster op je laptop. Zonder bewegingssensor schakelt de pagina na 1,5 s over op een **touchpad**: sleep in het gestippelde vak om te richten, en klik of houd ingedrukt op de vlam. Elk venster moet zichtbaar blijven (een tabblad op de achtergrond pauzeert).

Instellingen via omgevingsvariabelen: `PORT=3000` en `MAX_PLAYERS=6`.

## Wat zit erin

| Bestand | Wat |
|---|---|
| `server.js` | Node-server: serveert de pagina's, stuurt berichten door tussen gsm's, projectie, tracker en fx-brug, maakt de QR-code |
| `public/lee-game.js` | **De spellogica**: verhaal, kamers, vlamlagen, teksten, timers. Zonder tekenen of netwerk, dus volledig testbaar. Gedeeld door projectie en tests |
| `public/display.html` | Projectie: vijf scherven, kaarslicht en duisternis, de kamers tekenen en animeren, geluid (Web Audio, geen bestanden), debug-HUD, minikaart, QR-code |
| `public/index.html` | Gsm: opening, kalibreren (richt op de poort), de vlam met haar lagen, tikken en vasthouden, verteltekst, eindscherm, touchpad-fallback, debugpaneel |
| `public/lee-math.js` | Kamerinstellingen (`ROOM`, in meter) + straalwiskunde, gedeeld door projectie, tracker en tests |
| `public/tracker.html`, `tracker-yolo/` | Trackers die de positie van elke bezoeker in de kamer bepalen (zie [Tracking](#tracking-waar-staat-iedereen)) |
| `tools/fx-bridge.js` | Zet de effecten (lamp, wind, bel) om in echte acties via een url per effect |
| `render.yaml` | Om de server online te zetten bij Render |
| `Dockerfile`, `deploy/` | Alternatief: de server op een eigen VPS (Docker Compose + Caddy) |
| `test/` | Automatische tests (zie [Testen](#testen)) |

## Bediening

### Gsm

1. **Opening**: drie zinnen verschijnen één voor één. Tik _Steek een kaars aan_ → vraagt toestemming voor de bewegingssensor (iOS), houdt het scherm wakker, verbindt.
2. **Richt je kaars op de poort**: richt op het kruis in het midden van de poort en tik _Hier is de poort_. Dat is meteen de start van het verhaal.
3. **Spelen**: bovenaan de kamer, in het midden je vlam, daaronder de verteltekst (of Lee, vanaf de kapel) en je opdracht.
   - **Tik** ergens op de vlam = tikken.
   - **Vinger op de vlam laten liggen** = vasthouden. Beweeg intussen je gsm om te trekken of te zwaaien.
4. **Eindscherm** met je vlam in jouw kleur. _Nog eens_ begint opnieuw.
5. _Herricht_ als de lamp verschoven is: je voortgang blijft. Herladen mag ook: je houdt je id, kleur en voortgang.

**Gebaren van de browser staan uit tijdens het spelen**: knijpen om te zoomen (ook op iOS, dat `user-scalable=no` negeert), dubbeltikken, het vergrootglas en menu bij lang drukken, tekstselectie, scrollen en naar beneden trekken om te herladen. De pagina staat vast; enkel het debugpaneel scrollt nog (buiten de vlam). Je mag met meerdere vingers op de vlam drukken: je houdt vast zolang er minstens één vinger op ligt. Op Android gaat de pagina bij de start volledig scherm. Opent iemand de link in de browser van een app (Google-app, Instagram, …), dan vraagt het startscherm om Safari of Chrome te gebruiken: die app-browsers hebben vaak eigen gebaren op lang drukken.

Wat je vlam op de gsm doet, hoort bij het verhaal: ze **trilt** (en de gsm zoemt, op Android) als je dicht bij de grendel komt, **buigt** tegen je beweging in, krijgt **jouw kleur** na de kapel, en gloeit op als Lee spreekt. Gedoofd zie je een rookpluimpje.

### Projectie (toetsen)

| Toets | Wat |
|---|---|
| `F` | volledig scherm |
| `A` | geluid aan (na het openen één keer nodig) |
| `D` | debug-HUD en minikaart aan/uit |
| `Q` | QR-code aan/uit |
| `R` | spel resetten (iedereen terug naar de gang; het glasraam blijft) |
| `G` | glasraam leegmaken (bv. 's ochtends voor de expo) |
| `O` | alle interactieve plekken omcirkelen, met de aim-assist als tweede cirkel |
| `L` | donkerte aan/uit (handig met `O`) |
| `+` / `-` | lamp groter / kleiner |
| `M` | minikaart |
| `E` | rand meeschuiven (straal-modus) |
| `1` / `2` / `3` | fysiek effect testen zonder te spelen: lamp / wind / bel (aan-uit) |

De HUD toont per speler: Hz, vertraging, kamer, of de kaars uit is, de vlamlagen, of hij vasthoudt en zijn lampsnelheid `v` (schermbreedtes per seconde). Daaronder de laatste gebeurtenissen (kamer klaar, fx aan/uit).

**Robuust tijdens de expo**

- De projectie bewaart de voortgang van alle spelers elke 2 s (localStorage). Herlaadt de projectie, dan speelt iedereen gewoon verder. Een gsm die posities stuurt maar die het spel niet kent, begint automatisch in de gang.
- Het glasraam wordt bewaard tot je `G` drukt. Is het vol (24 stukjes), dan krijgt het oudste stukje de nieuwe kleur.

## Aanpassen

Alles wat het spel bepaalt, staat bovenaan `public/lee-game.js`:

- **`CFG`**: alle tijden en afstanden. Bijvoorbeeld `snuffSpeed` en `snuffTime` (hoe snel je mag bewegen voor je kaars dooft), `assist` (aim-assist), `kapelStillS` (hoe lang stilhouden), `poortHoldS`, `candleBurnMs`, `restAfterMs`, `panes` (stukjes in het glasraam).
- **`ROOMS`**: waar alles in elke scherf staat, in scherfcoördinaten (`u`, `v` van 0 tot 1, `r` = straal als fractie van de scherfbreedte). Controleer met `L` + `O` op de projectie.
- **`TEXT`**: alle teksten op de gsm (opdrachten, verteller, Lee, eindtekst). De openingstekst staat in `public/index.html`.

In `public/display.html` staan bovenaan `CFG` (lampgrootte, donkerte, verhouding van de scherven, hoeveel groter de poort is) en `SHARDS` (vorm en kanteling van elke scherf). De volgorde op de muur is links → rechts: gang, toren, **poort (midden)**, slaapzaal, kapel. Het kalibratiekruis ligt zo midden in de poort.

### Eigen beelden

Zet een afbeelding per kamer in `public/shards/` met de naam van de kamer: `gang.jpg`, `toren.jpg`, `poort.jpg`, `slaapzaal.jpg`, `kapel.jpg` (staand, verhouding ongeveer 0,72 : 1). Is het bestand er, dan gebruikt de projectie het als achtergrond in plaats van de getekende placeholder. De interactieve delen (kaarsen, web, touw, luiken, glasraam, deuren) blijven er bovenop getekend, dus laat die plekken in je illustratie leeg of rustig, en pas zo nodig `ROOMS` aan.

**Al klaar:** `gang.jpg` (vier geschilderde kaarshouders + rode lantaarn als godslamp) en `toren.jpg` (klok en touw in het midden). `ROOMS` is op die beelden afgestemd. Bij een echt beeld tekent de projectie enkel wat moet veranderen: in de gang de vlammen op de lonten, in de toren het web en het luiden (de toren trilt, licht golft over het brons, stof valt, duiven vliegen op). De geschilderde klok en het touw worden niet overgetekend.

**Slaapzaal:** twee beelden van dezelfde kamer: `slaapzaal.jpg` (nacht, luiken dicht, met een klein zwart haakje als grendel op de rechterluik) en `slaapzaal-open.jpg` (ochtend, luiken open, gordijn waait binnen). Ze moeten precies op elkaar liggen. Als je de grendel lostikt, glinstert en rammelt hij even. Tijdens het opzij duwen schemert het ochtendbeeld al een beetje door; zijn de luiken open, dan vloeit de hele kamer in ±1,5 s over van nacht naar ochtend en dwarrelt er stof in het licht. Vallen de luiken weer dicht, dan vloeit ze langzaam terug.

**Kapel:** `kapel.jpg` (spitsboograam met kleurloos grijs glas boven een altaar met drie kaarsen). Het raam heeft 21 stukjes glas: twee bogen met elk 2 × 4 ruitjes en 2 puntige stukken bovenaan, plus de ruit helemaal bovenaan. Hun hoekpunten staan in `ROOMS.kapel.panes`, en het aantal bezoekers dat het raam vult (`CFG.panes`) volgt daaruit. Elke bezoeker die klaar is, kleurt één stukje (van onder naar boven, de ruit als laatste). De kleur ligt als tint over het geschilderde glas, zodat het lood en de textuur zichtbaar blijven. Wie in de kapel stilhoudt, ziet zijn eigen stukje al oplichten. De vlammen van de altaarkaarsen komen op de geschilderde lonten. Een nieuw kapelbeeld met een ander raam? Dan moet je `ROOMS.kapel.panes` opnieuw opmeten.

**Poort:** drie beelden van exact dezelfde plek: `poort.jpg` (oude poort, dicht, met een kier licht), `poort-open.jpg` (deuren open, daarachter een donker klaslokaal van vandaag, met een witte schakelaar rechts naast de poort) en `poort-licht.jpg` (dezelfde klas met het licht aan). Terwijl je de deuren openduwt, gloeit de kier op. Gaat de poort open, dan vloeit het open beeld in ±1,5 s over en schemert de klas door de duisternis; de schakelaar licht zachtjes op tot iemand erop tikt. Tik je, dan springt het licht snel aan (samen met de echte lamp). Gaat de lamp uit en valt de poort dicht, dan vloeit alles langzaam terug.

Alle vijf kamers hebben nu een eigen beeld; de getekende placeholders worden enkel nog gebruikt als een beeld ontbreekt.

De oude scherven (`shard1-3.jpg`) staan er nog, maar worden niet meer gebruikt: er zitten moderne voorwerpen in geschilderd van het vorige concept.

## Lamp, waaier en bel (fx-brug)

De projectie stuurt de fysieke effecten als `{t:"fx", name, on}` naar de server, die ze doorgeeft aan een **fx-brug**:

- `lamp` aan/uit: de echte lamp (schakelaar in de poort, brandt 7 s)
- `wind` aan/uit: de waaier (zolang de luiken in de slaapzaal open zijn, 15 s)
- `bel` aan (en na 2,5 s uit): als iemand de klok luidt. Het geluid zelf komt al uit de projectielaptop: sluit daar de box op aan.

```bash
npm run fx                                         # enkel loggen
node tools/fx-bridge.js tools/fx-config.json       # met jouw urls
```

Kopieer `tools/fx-config.example.json` naar `tools/fx-config.json` en vul per effect een url in voor _aan_ en _uit_. Dat werkt met bijvoorbeeld een **Shelly**-stekker (`http://<ip>/relay/0?turn=on`) of een Arduino/ESP32 met een kleine webserver. Testen zonder hardware: toets `1`, `2` of `3` op de projectie.

## Testen

```bash
npm test        # server, straalwiskunde, spellogica (19 scenario's) en fx-brug — geen browser nodig
npm run e2e     # end-to-end in een echte Chrome (zie hieronder)
```

**`test/game-test.js`** speelt het hele verhaal na met virtuele spelers: elke kamer, aim-assist, vasthouden en trekken, de grendel zoeken, stilhouden, kaars doven en opnieuw aansteken (godslamp, kaars, andere speler), Lee vergeet, individueel spelen, twee spelers die versnellen, het glasraam dat volloopt, Lee die in slaap valt, voortgang bewaren en terugzetten.

**`test/e2e.py`** start de server en opent in een headless Chrome de projectie en twee echte gsm-pagina's (op gsm-formaat, in touchpad-modus), plus een nep-gsm in straal-modus en een fx-brug. Het speelt het volledige verhaal en controleert 43 dingen, onder meer: alle kamers en teksten op de gsm, de vlam die trilt bij de grendel, kaars doven en opnieuw aansteken, een laatkomer, de bel/wind/lamp bij de fx-brug, het eindscherm en het glasraam, de projectie herladen midden in het spel, de gsm herladen, _Nog eens_, Lee die in slaap valt, en dat er geen JavaScript-fouten zijn. Screenshots komen in `test/screens/`.

**`test/slow-line.py`** zet een proxy tussen gsm en server die maar 800 B/s doorlaat met 150 ms vertraging, laat de gsm 30 s bewegen en meet hoe ver de lamp achterloopt. Moet onder 1 s blijven (vroeger liep dat op tot 6 s en meer). Draaien met `python3 test/slow-line.py`.

**`test/gestures.py`** stuurt echte aanrakingen naar de gsm-pagina (Chrome DevTools Protocol, gsm-scherm met touch): vasthouden en slepen over de vlam, een tweede vinger erbij en weer weg, lang drukken, knijpen, dubbeltikken (ook de Safari-variant: de tweede tik van een dubbeltik wordt geblokkeerd), contextmenu, tekstselectie, scrollen, en of een vingertik nog een kaars aansteekt. 26 controles. Draaien met `python3 test/gestures.py`.

**`test/bad-line.py`** zet `test/badline.js` tussen gsm en server: een mobiele lijn met vertraging, jitter en een dode verbinding. Controleert dat de projectie bij een ping van ±250-480 ms nog minstens 20 posities per seconde krijgt, en dat de gsm na een half-open verbinding (wifi ↔ 4G, iOS-scherm even uit) zelf opnieuw verbindt met dezelfde id. Draaien met `python3 test/bad-line.py`.

Eenmalig installeren: `pip install playwright && python -m playwright install chromium`. Een eigen Chrome gebruiken: `CHROME=/pad/naar/chrome npm run e2e`.

**Wat de tests niet kunnen nagaan**: alles wat een echte gsm vraagt (gyroscoop, iOS-toestemming, trillen, wake lock), het geluid, de echte trackers en de beleving. Daarvoor dient het speeltestprotocol hieronder.

## Speeltestprotocol (verhaal)

Laat testers spelen zonder uitleg. Noteer per tester: toestel, tijd per kamer (HUD-log), waar ze vastliepen, en wat ze erover zeggen.

1. **Opening**: lezen ze de drie zinnen? Weten ze wat ze moeten doen na het kalibreren?
2. **Gang**: vinden ze de kaarsen zonder hulp? Snappen ze dat tikken op de vlam "aansteken" is?
3. **Kaars doven**: doven ze per ongeluk? Te vaak (`snuffSpeed` hoger) of nooit (lager)? Vinden ze de godslamp om opnieuw aan te steken?
4. **Toren**: snappen ze vasthouden + gsm naar beneden trekken? Hoe lang duurt het?
5. **Slaapzaal**: zoeken ze de grendel met de trillende vlam, of tikken ze willekeurig? Voelen ze de waaier en verbinden ze die met de luiken?
6. **Kapel**: lukt stilhouden (`stillSpeed`, `kapelStillS`)? Merken ze dat Lee nu spreekt?
7. **Poort en einde**: zien ze de echte lamp aangaan? Lezen ze het eindscherm? Zoeken ze hun kleur in het glasraam?
8. **Wegwijzer**: weten ze telkens naar welke scherf ze moeten (pulserende rand, kamernaam op de gsm)?
9. **Samen**: twee of drie mensen tegelijk. Storen ze elkaar? Worden ze nieuwsgierig door de bel of wind van een ander?
10. **Totale tijd**: doel ±3 minuten. Welke kamer duurt te lang?

## Tracking: waar staat iedereen?

De lamp kan op twee manieren bewegen (instelling _Straal met positie_ op de gsm):

1. **x/y-modus**: de gsm zet zijn hoeken zelf om naar een plek op de muur. Werkt zonder camera, maar klopt niet meer als je na het kalibreren opzij wandelt. Het touchpad gebruikt altijd deze modus.
2. **Straal-modus** (standaard): de gsm stuurt zijn hoeken, de projectie combineert die met je plek in de kamer (van een tracker). Zonder tracker gebruikt de projectie `ROOM.defaultPos`, en werkt het als de x/y-modus.

### Straal-modus met positie (gyroscoop + camera)

Tot nu toe stuurde de gsm een x/y op de muur. Wandel je na het kalibreren een stuk opzij, dan klopt de lamp niet meer. In de **straal-modus** stuurt de gsm enkel zijn **hoeken** (yaw/pitch), en combineert de projectie die met **waar je in de kamer staat**. Zo trekt de projectie een echte straal van jouw gsm naar de muur. Je kalibreert één keer, daarna mag je rondwandelen.

| Bestand               | Wat                                                                                                                                           |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/lee-math.js`  | Kamerinstellingen (`ROOM`, in meter) + straal, kalibratie, rand meeschuiven, homografie. Gedeeld door projectie, tracker en tests             |
| `public/tracker.html` | Tracker: laptop met webcam **hoog achter de bezoekers**. Zoekt de gekleurde lichtrand van elke gsm en rekent die om naar een plek in de kamer |
| `test/ray-test.js`    | Test van de straalwiskunde                                                                                                                    |

**Hoe het werkt**

1. Elke gsm krijgt van de server een **trackingkleur** (fel rood, groen, blauw, geel, …) en toont die als dikke rand rond het scherm. Het scherm kijkt naar de bezoeker, dus naar een camera achter hem.
2. De tracker zoekt per kleur de lichtvlek in het camerabeeld en zet die via een **homografie** om naar een positie `x, z` in meter op gsm-hoogte (`ROOM.phoneHeight`).
3. Bij het kalibreren richt de bezoeker op het kruis (in het midden van de poort). De projectie weet waar hij staat en rekent uit welke hoek dat zou moeten zijn: het verschil is de offset.
4. Daarna: straal = positie + (hoeken + offset), gesneden met de muur (`z = 0`).

**Kamer instellen**: pas de maten bovenaan `public/lee-math.js` aan (breedte en hoogte van het beeld, hoogte van de onderkant, …). Wereld: `x` langs de muur, `z` de kamer in.

**Tracker kalibreren**

1. Open `http://localhost:3000/tracker` op de laptop met de webcam (localhost mag de camera gebruiken zonder https), klik _Camera aan_.
2. **Camera**: vink _belichting vast_ aan en zet de belichtingstijd zo laag dat enkel de gsm-randen nog oplichten. Vink ook _witbalans vast_ en _focus vast_ aan (enkel in Chrome en als de webcam het toelaat; anders in de software van de camera).
3. **Negeerzones**: kies _sleep een negeerzone_ en trek een rechthoek over de projectie, nooduitgangbordjes, lampen en ramen. Controleer met _toon wat de camera ziet als kleur_ dat er buiten de gsm's niets meer gekleurd oplicht.
4. Leg **9 kruisjes in 3 rijen** (vooraan, midden, achteraan, telkens links, midden en rechts) over de hele zone waar mensen staan. Meet ze nauwkeurig op en vul hun `x, z` in. Met _+ punt_ voeg je punten toe (4 tot 12).
5. Kies bij _Vang met_ de gsm waarmee je kalibreert, houd hem op **borsthoogte** boven kruisje 1 en klik _Vang_. De tracker middelt 1 seconde. Herhaal voor elk kruisje.
6. Lees de fout af: per punt de afwijking in cm als dat punt niet meetelt, en het gemiddelde in de statusregel. Een goed resultaat is onder de 5 tot 10 cm. Staat er een punt op _verdacht_, meet dat kruisje dan na of vang het opnieuw.
7. Zonder camera kan je ook testen: **sleep een speler op de kaart** in de tracker om een positie te simuleren.

Vanaf 6 punten corrigeert de tracker ook de **lensvervorming** van een groothoekwebcam, maar enkel als dat de fout echt kleiner maakt.

**Hoe de tracker een gsm vindt**

- Per trackingkleur zoekt hij samenhangende vlekken, geen gemiddelde van alle gekleurde pixels. Eén verdwaalde reflectie trekt de positie dus niet meer weg.
- Vlekken die te groot zijn voor een gsm (meer dan 12% van de beeldbreedte) tellen niet mee.
- Zijn er meerdere vlekken, dan kiest hij de grootste die het dichtst bij de vorige plek ligt. Stukken vlak ernaast (een duim over de rand) tellen mee.
- De positie gaat door een **One Euro-filter**: stabiel als iemand stilstaat, weinig achterstand als iemand wandelt. Regel bij met _Min-cutoff_ en _Beta_. Op de kaart is het kleine bolletje de ongefilterde meting.
- Elk camerabeeld wordt precies één keer verwerkt (`requestVideoFrameCallback`), op 480 px breed (instelbaar).

**Nauwkeurigheid in de opstelling**

- Hang de camera **zo hoog mogelijk**. De tracker rekent met één vaste gsm-hoogte (`ROOM.phoneHeight`). Wie zijn gsm 20 cm lager houdt, lijkt dichter bij de camera te staan, en dat effect is kleiner naarmate de camera hoger hangt.
- Kalibreer met de gsm op de hoogte waarop bezoekers hem vasthouden.
- Kalibreert een bezoeker zijn kaars voor de camera hem zag, dan rekent de projectie de offset opnieuw uit zodra de eerste positie binnenkomt (binnen 2 s). Lukt dat niet, dan toont de debug-HUD _gekalibreerd ZONDER positie: herricht_.
- Bij het kalibreren gebruikt de projectie de gemiddelde positie van de laatste halve seconde. Een sprong in de meting blijft zo niet de hele sessie in de offset zitten.

**Projectie**: de minikaart linksonder toont iedereen van bovenaf met zijn straal. Achter elke speler staat `camera`, `manual`, `oud` (even uit beeld, laatste plek wordt gebruikt) of `standaard` (nog nooit gezien: `ROOM.defaultPos`). Toetsen: `M` kaart, `E` rand meeschuiven.

**Gsm**: _Straal met positie_ staat standaard aan. Zet je het uit, dan werkt alles zoals vroeger (x/y). De touchpad-fallback stuurt altijd x/y.

**Nog te testen in het echt**

- Blijft de kleurherkenning goed werken met de projectie aan (het geprojecteerde licht kan ook kleur hebben)? Eventueel de camera iets lager richten, onder het beeld.
- Hoeveel spelers tot kleuren in de war raken? Zes felle kleuren is een redelijke grens.
- Iemand die zijn gsm plat of met de hand bedekt houdt, valt uit beeld: dan wordt de laatste positie gebruikt.
- Knipperende codes per gsm (in plaats van kleuren) zijn een mogelijke volgende stap als kleuren niet volstaan.

### YOLO-tracker (`tracker-yolo/`)

Een Python-tracker die de browsertracker kan vervangen. In plaats van enkel de gekleurde gsm-rand te volgen, ziet hij **de mensen zelf** (YOLO-pose + ByteTrack) en neemt hij hun **voeten** als positie. De kleurrand dient enkel nog om te weten **welke gsm bij welke persoon hoort**. Valt de kleur even weg, dan blijft de persoon gewoon gevolgd.

| Bestand                         | Wat                                                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `tracker-yolo/tracker.py`       | Camera, YOLO-pose, koppelen, versturen, voorbeeldvenster                                               |
| `tracker-yolo/linking.py`       | Testbare kern: homografie, voetpunt, kleurvlekken, vlek → pols, koppel-logica, One Euro, loop-kalibratie |
| `tracker-yolo/room.json`        | De 4 merktekens op de vloer (meter) en de kamermaten. Gelijk houden met `ROOM` in `public/lee-math.js` |
| `tracker-yolo/calib.json`       | Wordt gemaakt bij het kalibreren en bij het starten geladen                                            |
| `tracker-yolo/tests/`           | `pytest`-tests, zonder camera of model                                                                 |

**Installeren (eenmalig)**

Nodig: Python 3.10 – 3.13 (getest met 3.12).

```bash
cd tracker-yolo
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**Starten** (server draait al met `npm start`)

```bash
cd tracker-yolo
source .venv/bin/activate
python tracker.py --camera 0 --server ws://localhost:3000
```

- De eerste keer downloadt Ultralytics het model `yolo11n-pose.pt` (6 MB). Daarna werkt alles offline.
- Op macOS vraagt het systeem cameratoegang voor de terminal. Weigerde je dat ooit: _Systeeminstellingen → Privacy en beveiliging → Camera_.
- `--device auto` kiest zelf: `mps` op Apple Silicon, `cuda` als er een NVIDIA-kaart is, anders `cpu`.
- Andere webcam: `--camera 1`. Zwaarder maar nauwkeuriger model: `--model yolo11s-pose.pt`. Zonder venster (enkel statusregels): `--no-window`. Alle opties: `python tracker.py --help`.
- Laat **maar één tracker tegelijk** draaien (deze of `/tracker` in de browser), anders sturen ze allebei posities.

**Kalibreren (vervangt het tekenen van de zone)**

1. Plak 4 kruisjes op de vloer op de plekken uit `room.json` (standaard x = −1 en +1 m, z = 1,5 en 3,5 m van de muur).
2. Druk **C** in het voorbeeldvenster. Het venster zegt _Ga op merkteken 1 staan … en druk SPATIE_.
3. Ga met je voeten op kruisje 1 staan en druk **SPATIE** (of laat iemand anders drukken). De tracker middelt 1 seconde je voetpunt. Staan er meerdere mensen in beeld, dan meet hij de grootste (dichtst bij de camera); die krijgt het label _MEET_.
4. Herhaal voor 2, 3 en 4. De kalibratie wordt opgeslagen in `calib.json`.
5. Controleer meteen: het **raster van 1 m** en de 4 merktekens worden terug op het camerabeeld getekend. Liggen de gele kruisjes op de tape en lopen de lijnen evenwijdig met de vloertegels, dan klopt het.

**Kalibreren door te klikken** (handig als de laptop zelf de camera is, of als je alleen bent)

1. Zorg dat de 4 kruisjes vrij in beeld liggen en druk **K**. Het beeld bevriest, zodat wie door het beeld loopt niet stoort.
2. Klik op kruisje 1, dan 2, 3 en 4 (de terminal en het venster zeggen telkens welk kruisje en welke x/z). Een **zoomlens** in de hoek helpt om precies op het midden te klikken.
3. Mis geklikt? **Backspace** of **rechtsklik** wist het vorige punt. Stond er toch iemand in de weg? **SPATIE** neemt een nieuw beeld.
4. Na het vierde punt wordt de kalibratie opgeslagen en zie je het raster op de vloer.

Klik op het punt waar de kruisjes de **vloer** raken: de YOLO-tracker rekent met voeten, niet met de gsm op borsthoogte. **ESC** stopt de kalibratie, de vorige blijft dan gelden.

**Toetsen in het voorbeeldvenster**: `C` kalibreren door te staan · `K` kalibreren door te klikken · `SPATIE` meten (C) of nieuw beeld (K) · `Backspace` vorige wissen · `ESC` kalibratie stoppen · `R` koppelingen wissen · `G` raster · `M` kleurmasker · `Q` stoppen.

Het venster toont skeletten, track-id's (`T3`), de gekoppelde gsm (`T3 -> p2 (kleur)`), het voetpunt met `x/z` in meter en de bron (`enkels`, `enkel` of `box`), de gevonden kleurvlekken, de zoekstraal rond de polsen, het vloerraster, fps en of de server verbonden is. Een `*` achter een persoon betekent: in dit beeld kleurbewijs gezien.

**Hoe een gsm aan een persoon gekoppeld wordt**

- **Voetpunt**: midden tussen de enkels als beide enkels zeker genoeg zijn (> 0,3), anders één enkel, anders de onderkant van de box. De voeten staan op de vloer, dus hier speelt `ROOM.phoneHeight` geen rol meer.
- **Kleur**: per gsm zoekt de tracker vlekken in zijn trackingkleur en wijst elke vlek toe aan de dichtste **pols**, binnen een straal van 0,35 × de hoogte van die persoon in beeld (`--radius`).
- **Plakkerig**: een gekoppelde gsm blijft bij zijn persoon, ook als de kleur even wegvalt. Pas na **8 beelden op rij** tegenbewijs (de kleur bij een andere persoon) wisselt hij (`--switch-frames`). Een nieuwe koppeling vraagt 2 beelden bewijs (`--link-frames`).
- **Auto-link**: is er precies één vrije gsm en één vrije persoon, dan koppelt de tracker ze meteen. Testen met één persoon werkt zo ook zonder kleurherkenning. Uitzetten met `--no-auto-link`.
- **Track kwijt**: de koppeling wacht 1,5 s (`--grace`). Verschijnt er in die tijd een nieuwe track vlak bij de oude voeten, dan erft die de koppeling.
- Posities gaan door een One Euro-filter en worden ~30 keer per seconde als `pos` verstuurd (enkel voor gekoppelde personen). Daarnaast stuurt de tracker ~10 keer per seconde `people` met **iedereen** in beeld. De projectie toont niet-gekoppelde mensen als **grijze bolletjes** op de minikaart.

**Belichting: het lastige compromis**

YOLO moet de mensen kunnen zien, de kleurherkenning wil net een donker beeld waarin enkel de gsm-randen oplichten. In een donkere expozaal is dat het grootste risico.

- Begin met automatische belichting en kijk of de skeletten stabiel blijven. Zet dan `M` (kleurmasker) aan en kijk of de randen nog als kleur gezien worden.
- Te veel valse kleur (vooral rood en oranje op huid of kleding)? Verhoog `--v-min` en `--s-min`. Randen niet gezien? Verlaag ze, of verhoog `--h-margin`.
- Lukt beide niet tegelijk, dan helpt wat zwak licht op de vloer (buiten de projectie), of een camera met infraroodverlichting voor de personen.

**Testen zonder camera**

Vanuit de hoofdmap van het project:

```bash
(cd tracker-yolo && .venv/bin/pytest)    # linking.py
npm test                                 # server (ook het people-bericht) en straalwiskunde
```

#### Testprotocol in de echte zaal (YOLO-tracker)

Noteer telkens camerahoogte en -positie, resolutie, model en of de projector aan staat.

1. **Eén persoon wandelt en richt**: kalibreer (C), loop het raster af en kijk of `x/z` in het venster klopt met de tape (verwacht: < 15 cm). Kalibreer de kaars op de gsm, wandel 2 m opzij en richt opnieuw op het kruis. Ligt de lamp er nog op?
2. **Twee mensen kruisen**: elk met een gsm, laat ze langs elkaar lopen (ook vlak achter elkaar, zodat de camera er even maar één ziet). Blijven `T… -> p…` correct? Wisselen de koppelingen, en zo ja: herstellen ze zich na enkele seconden door de kleur? Noteer hoe vaak het fout gaat op 10 keer kruisen. Probeer ook `--switch-frames 4` en `15`.
3. **Gsm 3 seconden wegsteken** (in de zak of tegen de borst): de persoon moet gekoppeld blijven en zijn lamp blijft op de juiste plek. Haal hem dan weer boven: geen sprong naar een andere persoon?
4. **Projector aan vs. uit**: zet `M` aan. Hoeveel valse vlekken komen er bij met de projectie aan? Worden de randen nog gevonden? Probeer de belichting en `--v-min/--s-min`. Staat er iemand zonder gsm in beeld: blijft die grijs op de minikaart?
5. **FPS**: lees fps en YOLO-ms af in het venster, met 1, 3 en 6 mensen in beeld, op `yolo11n-pose.pt` en `yolo11s-pose.pt`, en met `--imgsz 480`. Doel: ≥ 20 fps. (Op een M4 Pro: ~7 ms per beeld voor YOLO op `mps`.)
6. **Voeten uit beeld**: ga vlak voor de camera of aan de rand staan. Valt het voetpunt terug op `box`? Klopt de positie dan nog ongeveer?

## Online zetten met Render (aanrader)

Geen tunnels: de server draait bij Render, met een vaste https-url (`https://lee-xxxx.onrender.com`, of je eigen `lee.palleys.be`). Gsm's verbinden via wifi of 4G, de projectielaptop opent gewoon `/display`, en de QR-code klopt vanzelf. Render draait `server.js` als één doorlopend proces, dus gsm's en projectie zitten altijd op dezelfde server (op Vercel is dat niet zo).

**1. De map op GitHub zetten (eenmalig)**

Zorg eerst dat `server.js` en `package.json` de nieuwe versies zijn: Render zet online wat in de repo staat. `.gitignore` houdt `node_modules`, de Python-omgeving van de tracker, het YOLO-model en de back-up buiten git.

```bash
cd ~/Files/LEEuwstraat/lee-techtest-yolo
git init
git add .
git commit -m "Lee: verhaalprototype"
```

Maak op github.com een nieuwe (privé) repo `lee` en volg de stappen onder _push an existing repository_ (`git remote add origin …` en `git push -u origin main`). GitHub Desktop werkt ook: _Add existing repository_ → _Publish repository_.

**2. Render koppelen (eenmalig)**

1. Maak een account op [render.com](https://render.com) en log in met GitHub.
2. _New_ → _Blueprint_ → kies de repo `lee`. Render leest `render.yaml` en maakt de web service `lee` aan (Node 22, regio Frankfurt, `npm ci --omit=dev`, `node server.js`, gezondheidscheck op `/health`).
3. Na een paar minuten staat er een url zoals `https://lee-xxxx.onrender.com`. Controleer `…/health`.

**3. Eigen subdomein (optioneel)**

In Render: service `lee` → _Settings_ → _Custom Domains_ → voeg `lee.palleys.be` toe. Maak bij Combell een **CNAME**-record `lee` naar `lee-xxxx.onrender.com` (de exacte waarde toont Render). Render regelt zelf het https-certificaat.

**Updaten**: `git commit` + `git push`. Render bouwt en zet de nieuwe versie automatisch online.

**Gebruiken**

- Projectie: `https://<jouw-url>/display` (toets **F** en **A**). Gsm's scannen de QR-code.
- YOLO-tracker: `python tracker.py --server wss://<jouw-url>`. Browsertracker: `https://<jouw-url>/tracker`.
- fx-brug: `LEE_SERVER=wss://<jouw-url> npm run fx` op de laptop in de zaal (die kan de stekkers op het lokale netwerk bereiken).
- De live versie testen vanaf je Mac: `LEE_URL=https://<jouw-url> npm run e2e` (dit kleurt een stukje glasraam in: druk daarna **G** op de projectie).

**Gratis plan: om te weten**

- De server valt in slaap na 15 minuten zonder verkeer, en wakker worden duurt ongeveer een minuut (de eerste bezoeker ziet dan een laadpagina). Zolang de projectie openstaat, blijft hij wakker: de projectie stuurt elke minuut een seintje.
- Per maand krijg je 750 gratis uren, genoeg voor één service die altijd draait.
- Voor de expo zelf: zet `plan: starter` in `render.yaml` (betalend, valt nooit in slaap), of open de projectie een kwartier vooraf.
- Het glasraam en de voortgang worden bewaard in de browser van de projectielaptop, niet op de server. Gebruik dus steeds dezelfde laptop en browser.
- Alles gaat via het internet: de projectielaptop heeft een verbinding nodig. Zonder internet kan je altijd terugvallen op `npm start` op de laptop.
- **Vertraging?** Kijk in de HUD hoeveel Hz er per gsm binnenkomt (ideaal ±30). Bij een slechte verbinding komen er minder posities door. De gsm stuurt dan bewust minder (enkel de nieuwste positie telt), zodat de lamp niet seconden achter gaat lopen. Gewone vertraging (een verre server of tunnel) remt niet: pas als de oudste positie langer dan ±0,5 s onderweg is, slaat de gsm posities over.
- **Gsm blijft hangen?** De gsm pingt elke seconde. Komt er 3,5 s niets terug van de server, dan verbindt hij zelf opnieuw (zelfde id, dus zelfde kleur en voortgang). _Test & instellingen_ toont hoe vaak dat gebeurde.

## Vaste server op je VPS (alternatief)

Geen tunnels meer: de server draait op je VPS achter Caddy, met een vaste https-url (bv. `https://lee.palleys.be`). Gsm's verbinden via wifi of 4G, de projectielaptop opent gewoon `https://lee.palleys.be/display`, en de QR-code klopt vanzelf.

```
gsm's ──https/wss──┐
                   ├──> Caddy (https) ──> container "lee" (server.js)
projectielaptop ───┤
tracker + fx-brug ─┘   (draaien op de laptop in de zaal, verbinden met wss://lee.palleys.be)
```

**Eenmalig**

1. **DNS** (bij Combell): maak een A-record `lee` dat naar het ip-adres van je VPS wijst, zoals voor palleys.be.
2. **Bestanden naar de VPS** (vanaf je Mac, in deze map). De trackers, testen en `node_modules` gaan niet mee:
   ```bash
   rsync -av --exclude node_modules --exclude tracker-yolo --exclude '_backup-*' --exclude test ./ gebruiker@jouw-vps:~/apps/lee/
   ```
3. **Docker Compose**: voeg de service uit `deploy/docker-compose.example.yml` toe aan je `docker-compose.yml`, met `build` naar die map en in hetzelfde netwerk als Caddy.
4. **Caddy**: voeg het blok uit `deploy/Caddyfile.example` toe aan je Caddyfile. Caddy haalt zelf het certificaat en geeft websockets automatisch door.
5. Starten: `docker compose up -d --build lee` en Caddy herladen. Controleer `https://lee.palleys.be/health`.

**Updaten na een wijziging**: dezelfde `rsync`, dan `docker compose up -d --build lee`.

**In de zaal**

- Projectie: `https://lee.palleys.be/display` (toets **F** en **A**).
- YOLO-tracker: `python tracker.py --server wss://lee.palleys.be`. Browsertracker: `https://lee.palleys.be/tracker`.
- fx-brug: `LEE_SERVER=wss://lee.palleys.be npm run fx`. De brug draait op de laptop, dus ze kan stekkers op het lokale netwerk aansturen.
- Testen van de live versie vanaf je Mac: `LEE_URL=https://lee.palleys.be npm run e2e`. Let op: dit telt als een speler en kleurt een stukje glasraam in. Druk daarna **G** op de projectie.

**Om te weten**

- Alles gaat nu via het internet: de projectielaptop heeft een (stabiele) verbinding nodig. De vertraging is meestal 20 à 50 ms heen en terug, veel minder dan een quick tunnel.
- Het glasraam en de voortgang worden bewaard in de browser van de projectielaptop, niet op de server. Gebruik voor de expo dus steeds dezelfde laptop en browser.
- Zonder internet in de zaal kan je altijd terugvallen op `npm start` op de laptop (zie hieronder).

## HTTPS voor je gsm (en meteen testen via 4G)

De makkelijkste manier is een **Cloudflare quick tunnel**. Die geeft je een publieke https-url naar je laptop, zonder account. Omdat die url publiek is, werkt ze ook als je gsm op **4G** zit: precies wat je wil testen.

```bash
# eenmalig installeren (macOS)
brew install cloudflared

# terwijl npm start draait, in een tweede terminal:
cloudflared tunnel --url http://localhost:3000
```

Je krijgt een url zoals `https://iets-willekeurigs.trycloudflare.com`.

1. Open op de laptop `http://localhost:3000/display?join=https://iets-willekeurigs.trycloudflare.com`. De QR-code toont dan de tunnel-url, maar de projectie zelf praat rechtstreeks met de server. Open je de projectie via de tunnel-url, dan maakt elke beweging de reis gsm → Cloudflare → laptop → Cloudflare → projectie, en dat voel je als vertraging.
2. Scan de QR-code met je gsm.
3. Nog vertraging? Op de projectie toont de HUD per gsm hoeveel posities per seconde (Hz) aankomen: rond 30 is perfect, rond 10 betekent een trage verbinding (de lamp blijft dan wel bij, maar minder vloeiend). Op de gsm toont _Test & instellingen_ hoeveel posities per seconde hij overslaat. Kijk ook naar _ping_ in _Test & instellingen_ op de gsm (de tijd heen en terug naar de server) en naar `fps` bovenaan de HUD van de projectie (minstens 50). Een quick tunnel loopt soms via een verre server: herstart hem dan, of zet gsm en laptop op hetzelfde wifi-netwerk met een eigen certificaat of vaste host.
4. `/health` toont hoeveel gsm's (`players`) en projecties (`displays`) verbonden zijn. Staat `displays` op 0, dan hangt de projectie aan een ander adres of een oude server.

Alternatief: deploy de map naar een host die websockets ondersteunt (bv. Render of Railway) als Node-app met `npm start`. Dan heb je een vaste url en hoeft je laptop niet als server te dienen.

## Hoe het technisch werkt

- **Sensor**: `deviceorientation` (relatief, geen kompas nodig). Op iOS via `DeviceOrientationEvent.requestPermission()` na een tik.
- **Geen gimbal lock**: hoeken → quaternion (conventie three.js `DeviceOrientationControls`) → richtingsvector → yaw/pitch. Een gsm rechtop houden is zo geen probleem.
- **Filter**: One Euro Filter op de hoeken (of op x/y).
- **Wie rekent wat**: de gsm stuurt enkel zijn richting (`o` of `p`, ~30 keer per seconde) en of je vinger op het scherm ligt (`h`). De **projectie** rekent de lamp uit, zet die om naar een plek in een scherf (`{shard, u, v}`), meet de lampsnelheid, en geeft dat elke frame aan `lee-game.js`. Het spel stuurt de toestand terug naar de gsm. De server is een domme doorgeefluik.
- **Berichten**

| Van → naar | Bericht | Wat |
|---|---|---|
| gsm → projectie | `o {yaw, pitch, h, s}` / `p {x, y, h, s}` | richting; `h: 1` = vinger op het scherm (vasthouden); `s` = volgnummer |
| server → gsm | `k {s}` | ontvangstbevestiging. De gsm stuurt geen nieuwe positie zolang de oudste onbevestigde langer dan ±0,5 s onderweg is (minstens 4, hoogstens 30 tegelijk), zodat er op een trage verbinding geen wachtrij (= groeiende vertraging) ontstaat |
| gsm → projectie | `tap`, `cal`, `again`, `idle` | tikken, kalibreren (= beginnen), opnieuw spelen, scherm verborgen |
| projectie → gsm | `st {room, roomName, task, lit, layers, done, …}` | toestand, enkel als er iets veranderd is |
| projectie → gsm | `say {who, text}` | verteltekst (`verteller`) of Lee (`lee`) |
| projectie → gsm | `hint {v}` | hoe hard je vlam trilt (0–1), in de slaapzaal |
| projectie → gsm | `end {color, pane, lines}` | eindscherm |
| projectie → fx-brug | `fx {name, on}` | lamp / wind / bel |
| tracker → projectie | `pos {id, x, z, src}`, `people {list}` | posities in de kamer |

- **Robuust**: automatisch herverbinden, zelfde id en kleur na herladen (localStorage), voortgang bewaard op de projectie, lamp dooft na 2,5 s zonder berichten en dimt na 20 s zonder beweging, server ruimt dode verbindingen op.

## Instellingen op de gsm

| Instelling                     | Wat het doet                                                                                                       |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Richten met                    | _achterkant_: gsm als zaklamp, camera naar de muur. _bovenkant_: gsm als afstandsbediening                         |
| Omzetting                      | _laserpointer (tan)_: beweegt zoals een echte straal op een vlakke muur. _lineair_: hoek rechtstreeks naar positie |
| Bereik horizontaal / verticaal | Hoeveel graden draaien de hele projectie dekt. Kleiner = gevoeliger                                                |
| Filter min-cutoff              | Lager = stabieler bij stilhouden, maar trager                                                                      |
| Filter beta                    | Hoger = minder vertraging bij snelle bewegingen                                                                    |
| Rand meeschuiven               | Draai je voorbij de rand, dan schuift het nulpunt mee. Vangt drift op zonder herkalibreren                         |
| Touchpad i.p.v. sensor         | Forceer de fallback                                                                                                |

## Technisch testprotocol (per toestel)

Noteer per toestel (merk, model, OS, browser) en per netwerk (wifi / 4G):

1. **Toestemming**: lukt de toestemmingsstap op iOS? Wat gebeurt er als je weigert?
2. **Sensor**: hoeveel Hz meldt het debugpaneel?
3. **Richting klopt**: draai rechts → lamp naar rechts? Kantel omhoog → lamp omhoog?
4. **Vasthouden**: blijft "houdt vast" in de HUD staan zolang je vinger op de vlam ligt, ook als je de gsm beweegt? (iOS kan bij een lange druk een menu tonen.)
5. **Drift**: kalibreer, speel 3 minuten, richt terug op het kruis. Hoeveel ligt de lamp ernaast?
6. **Vertraging**: ping op de gsm en "ms" op de projectie. Voelt trekken aan het touw traag aan?
7. **Precisie**: lukt het om de grendel en de schakelaar (de kleinste plekken) te raken?
8. **Trillen**: voel je het zoemen bij de grendel (Android)? Op iOS enkel de animatie.
9. **Meerdere spelers**: hoeveel vlammen tegelijk tot het niet meer donker aanvoelt? (`MAX_PLAYERS`)
10. **Onderbreking**: vergrendel het scherm, wissel van app, vliegtuigmodus. Komt de vlam terug met dezelfde voortgang?
11. **Batterij**: hoeveel procent na 10 minuten?

## Bekende beperkingen

- Trillen (`navigator.vibrate`) werkt niet op iOS.
- Screen Wake Lock werkt op iOS pas vanaf iOS 18.4.
- iOS laat de schermoriëntatie niet vergrendelen vanuit de browser; houd de gsm rechtop.
- Wie op iOS de toestemming weigert, krijgt de vraag pas opnieuw na het herladen van de pagina (of na het wissen van de site-instellingen).
- Een quick tunnel is enkel voor testen: de url verandert elke keer. Voor de expo gebruik je een vaste host.
- Gebaren van het **besturingssysteem** zelf kan een webpagina niet tegenhouden: vanaf de rand vegen (terug), de thuisbalk, het meldingencentrum, "Circle to Search" op Android. Hou daarom de belangrijke zones weg van de schermranden (de vlam heeft al marge door de lichtrand).
- iPhone kent geen volledig scherm voor webpagina's: de adresbalk blijft. Toevoegen aan het beginscherm zou dat oplossen, maar dat is te veel gevraagd van een bezoeker.
- Geluid op de projectie start pas na een toets of klik (`A`): browsers blokkeren automatisch geluid.
- De placeholders zijn getekend met canvas: functioneel, niet de eindvisual.
