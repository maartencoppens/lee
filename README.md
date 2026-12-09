# Lee – interactieve installatie (verhaalprototype)

Interactieve installatie voor de expo over het vertrek van Arteveldehogeschool uit **campus Leeuwstraat**. De bezoeker scant een QR-code, en **zijn eigen gsm wordt een kaars**. Daarmee schijnt hij op een projectiemuur met vijf glasscherven: de herinneringen van het gebouw, Lee.

Dit prototype speelt het **volledige verhaal** van begin tot einde. De volledige verhaallijn en de visuele uitwerking staan in het project-document `verhaallijn-lee.md`. Ontbrekende beelden (bv. de foute versies) tekent de projectie zelf als placeholder, tot je ze in `public/shards/` zet (zie [Eigen beelden](#eigen-beelden)). De versie van voor dit verhaal staat in `_backup-voor-foute-herinneringen-2026-12-06/`.

## Het verhaal in het kort: foute herinneringen

> _Vanavond gaat Leeuwstraat dicht. Lee haalt haar herinneringen door elkaar. Steek een kaars aan. In kaarslicht ziet ze weer hoe het was._

Lee, het gebouw, haalt de tijden door elkaar: in haar herinneringen aan het klooster zitten dingen van de school van nu. **Wat koud en wit is in een herinnering, hoort er niet.** Je houdt je kaars erop, Lee twijfelt (het beeld springt heen en weer tussen toen en nu), en dan kiest ze: de herinnering klopt weer, het ding vliegt eruit als een witte vonk, en **het echte voorwerp gaat aan in de zaal**, naast de bezoeker.

| # | Kamer | Wat niet klopt (koud licht) | Gefixt op de muur | Echt in de zaal (fx) |
|---|---|---|---|---|
| 1 | **Kloostergang** | tl-armatuur tegen de balken | de wandkaarsen branden | `tl`: een tl-buis floept aan |
| 2 | **Klokkentoren** | rode elektrische schoolbel naast de klok | de klok slaat één keer | `bel`: de schoolbel rinkelt |
| 3 | **Slaapzaal** | het kaarsje bij het bed links is een **led-kaarsje** (koud, beweegt niet) | een echte vlam | `nachtlamp` (een nachtlampje naast een bed of stoel) |
| 4 | **Kapel** | een moderne **spot** onder de balk werpt een koude bundel op het altaar | het raam, met **jouw stukje** in jouw kleur | `spot`: een koude spot schijnt op de vloer |
| 5 | **Poort** | de poort is **op slot**. De oude **sleutel** hangt in de **slaapzaal**, aan het bed het dichtst bij het raam: wie hem onderweg niet zag, moet terug. Tik erop (hij gaat naar je gsm), houd hem in het **slot** tot hij omdraait → erachter **een klaslokaal van vandaag** | de kloosterbinnenplaats | `lamp`: de grote lamp |

De eerste twee fouten zijn groot en duidelijk (de regel leren), daarna worden ze **steeds kleiner en subtieler**.

**Geen tekst op de gsm (9/12).** Tijdens het spelen toont de gsm enkel de lantaarn, de vijf vlammetjes en een klein vizier om opnieuw te richten. Wat Lee zegt (haar twijfel bij elke stap, haar reactie, een foute gok, de hulp) staat als **ondertitel op de muur, boven de scherf** waar die speler bezig is, met een vlammetje in de kleur van de speler (`drawCaptions` in `display.html`). Haar stem speelt nog op de gsm.

**De slaapzaal (beeld 9/12).** De fout is een lampje van nu met koud licht op het nachtkastje bij het eerste bed links; hersteld staat daar een kaars. **De sleutel is verstopt.** Hij is geschilderd (`public/shards/sleutel.png`) en hangt aan de stoel vooraan links, in de schaduw. In de gloed zie je hem amper; in de bundel glinstert hij. Nemen (tikken) kan pas als je hem in je bundel zag (`keySeenMs`, 4 s).

**De dievenlantaarn (9/12).** Je gsm is een lantaarn met een kaars erin en een luikje voor de lens (zoals de lantaarn van een poortwachter). **Luikje dicht** = een **brede, zwakke gloed** (`CFG.slitScale` × `lightR`): je vindt je weg in de herinnering, maar alles kleurt amber, ook het koude licht van een fout (`glowLight`, `glowWarm` in de `CFG` van `display.html`). **Schuif je duim omlaag**, waar ook op het scherm (je kijkt naar de muur, niet naar je gsm), dan gaat het luikje open: een **smalle, felle bundel** (`beamScale`). Enkel daarin zie je de echte kleuren, dus ook het koude wit. Zoeken gaat zo vanzelf: breed scannen met dicht luikje, iets verdachts bekijken met open luikje. Houd de bundel stil op de fout (`CFG.fixS`, 2 s) en Lee kiest. Loslaten = het luikje veert dicht. De onderste 40 px van het scherm doen niets (homebalk); knoppen blijven knoppen. Wie na `openNudgeMs` (10 s) het luikje nog nooit opende, hoort Lee: _Open je lantaarn. Laat me zien._ **Tikken** = iets **nemen** (de sleutel). Eén gebaar voor alles: schuiven = openen, ook aan de poort (de sleutel draait). Je kaars dooft nooit.

**Climax: kortsluiting.** Haal je het lokaal uit de poort, dan staat alles van vandaag tegelijk aan (`vol`). Daarna hapert alles en springen alle scherven heen en weer (`overbelast`), en dan: **klik, alles uit** (`zwart`): echte voorwerpen, projectie en geluid. Enkel de kaars op je gsm brandt nog, groter. Na een paar seconden keren de herinneringen terug in kaarslicht (`terug`): juist, maar **niet heel**. Lee: _Alles wat niet klopte, was van jullie. Ik wilde jullie niet vergeten. … Het is beter. Nog niet juist. Maar beter._ Eindscherm: _Wat van vandaag is, staat nu naast je. Wat van toen is, brandt in je hand. Neem het mee._

**Stem van Lee.** Ingesproken fragmenten zet je in `public/audio/` als `<naam>.mp3` (of `.m4a`, `.wav`, `.ogg`). De server maakt zelf de lijst (`/voices.json`) en stuurt audio met Range-ondersteuning (nodig voor iPhone). Wat ontbreekt, wordt overgeslagen; de tekst staat altijd ook op de gsm. `intro` en `einde` spelen op de **projectie** (boxen in de zaal); de intro begint niet opnieuw als ze al speelt, en het gezoem gaat zachter zolang Lee spreekt. `op-slot` speelt op de **gsm** van wie aan de poort staat (persoonlijk, ook met meerdere spelers).

Drie fragmenten:

| Bestand | Waar | Wanneer |
|---|---|---|
| `intro` | projectie | iemand steekt zijn kaars aan |
| `op-slot` | gsm van die bezoeker | de eerste keer aan het slot zonder sleutel |
| `einde` | projectie | na de black-out, als de herinneringen terugkeren (de terugkeer in kaarslicht duurt automatisch minstens zo lang als het fragment + 1,2 s; nu ±13,7 s) |

Meer kan altijd: de gsm speelt ook `fixed-<kamer>`, `mis-1..3`, `hint-<stap>`, `lee-<stap>` en `sleutel-gevonden` als die bestanden er zijn.

**Aan de poort met de sleutel** wordt je gsm de sleutel: in plaats van de kaars staat er een grote oude sleutel (_Schuif omlaag: de sleutel draait_), die omdraait zolang je omlaag geschoven houdt, net als de sleutel in het slot op de muur. Op de muur wordt je vlam dan een sleutel. Zolang iemand aan de dichte poort staat, glimt het slot zwak en hangt onder de poort een teken (sleutelgat + sleutel): grijs zonder sleutel, warm goud als iemand hem bij zich heeft.

**Spelregels die doorheen het hele verhaal gelden**

- **Individueel spelen, gedeelde ruimte.** Elke bezoeker doet elke kamer zelf. Komt er iemand een kamer binnen die net hersteld is, dan glipt de fout na 1,5 s terug (`forgetOnEnterMs`): Lee vergeet weer.
- **Samen herstellen.** Elke bezoeker die het einde haalt, herstelt de muur blijvend een beetje (`world.restored`): er zijn minder gaten in de scherven. Na `CFG.restoreFull` (30) bezoekers is er nog maar één gat per scherf, nooit nul. Het glasraam loopt vol met de kleuren van alle bezoekers.
- **De black-out treft iedereen.** Tijdens de overbelasting en de black-out staat het spel van de anderen even stil: hun vlam stottert koud mee en Lee zegt ook bij hen _Te veel… alles tegelijk…_, daarna gaat hun gsm mee op zwart. Er loopt nooit meer dan één climax tegelijk: wie ondertussen aan de poort staat, wacht even.
- **De sleutel.** Hangt in de slaapzaal (`ROOMS.slaapzaal.sleutel`) en kan altijd genomen worden met een tik, ook als je die kamer nog niet of niet meer speelt. Wie zonder sleutel aan de poort vasthoudt op het slot, hoort het rammelen en Lee zegt _Op slot. De sleutel… die hing ergens anders._ De tweede keer weet ze meer (_…sliep vlak bij het raam. Haar sleutel hing aan haar bed._). Een rammelend slot is geen foute gok.
- **Samen in één kamer.** Herstelt iemand een kamer terwijl een ander er nog speelt, dan blijft ze maar `sharedFixMs` (2,5 s) juist. Staat de poort open, dan slaat iedereen aan de poort sleutel en slot over. Wie de sleutel neemt, laat de spijker even leeg; wie nog zoekt, ziet hem snel terug.
- **Je kaars dooft nooit.** Snel bewegen mag; de godslamp in de gang is enkel decor.
- **Zoeken in het donker.** De herinneringen zijn donker: je ziet enkel wat in de lichtcirkel van je kaars valt (`CFG.lightR` per kamer, in scherfbreedte). De fouten geven zelf geen licht. Met meerdere spelers lichten er meerdere cirkels op.
- **Zoeken met je oren.** Hoe dichter je kaars bij de fout, hoe luider het elektrische gezoem op de projectie (`hintRange`). De gsm speelt geen warm/koud: pas als je licht **precies** op de fout valt, sputtert je vlam koud en trilt je gsm één keer.
- **Stilhouden.** Lee kijkt enkel mee als je je licht stilhoudt (`stillSpeed`): al vegend met je vinger op het scherm herstel je niets.
- **Gokken kost iets.** Houd je je licht stil op iets dat er altijd was (`missS`, 1 s), dan zegt Lee _Nee… dat was er altijd._ en flakkert je vlam. Er is geen straf. Eén gok telt pas opnieuw als je eerst loslaat.
- **Enkel Lee spreekt.** Onder je vlam staat Lee's twijfel (`TEXT.lee`). Die zegt wat ze zich herinnert en wat niet klopt, niet wat je moet doen.
- **Vastlopen = Lee helpt, laat.** Zonder vooruitgang (`CFG.helpMs`, in de gang sneller): na ±30 s herinnert Lee zich iets preciezer (`TEXT.near`, bv. _Het zoemt… ergens boven mijn hoofd_), na ±60 s licht de fout één keer kort op, en pas na ±90 s staat er een letterlijke uitleg op de gsm (`TEXT.task`).
- **Lee vergeet.** Een herstelde herinnering blijft 30 s juist (`fixedShowMs`), daarna komt de fout terug voor wie erna komt.
- **Lee slaapt** als er 20 s niemand meer speelt.
- **Wegwijzer.** De scherf van de kamer waar je naartoe moet, heeft een zacht pulserende rand.
- Een volledige run duurt **±3–4 minuten** (doel: gang ±20 s, de andere kamers 30–45 s). Te moeilijk? Maak `lightR` groter en `helpMs` korter.

## Opstarten met één handeling (expo en testdag)

Dubbelklik op **`Start Lee.command`** (macOS). Dat script (`start-lee.sh`):

1. houdt de laptop wakker zolang Lee draait,
2. start de server lokaal als `LEE_URL` naar deze laptop wijst (op Render draait die al online),
3. wacht tot de server antwoordt,
4. start de fx-brug (met `tools/fx-config.json` als die er is) en de camera-tracker **met cameravenster** (zet het op het laptopscherm, de projectie staat op de beamer; `TRACKER_WINDOW=0` in `start-lee.local` = zonder venster),
5. opent de projectie in Chrome in **kiosk-modus**: volledig scherm, geen balken, geen cursor, geluid meteen aan.

**Cmd+Q** sluit Chrome en stopt alles. Logs staan in `logs/`.

Instellingen zet je in een bestand `start-lee.local` naast het script (staat niet in git), bijvoorbeeld:

```bash
LEE_URL=https://lee.jouwdomein.be   # server op Render (standaard: http://localhost:3000, dan start de server lokaal)
CAMERA=1                            # andere webcam
TRACKER=0                           # zonder camera-tracker
JOIN_URL=https://iets.trycloudflare.com   # enkel bij een lokale server met tunnel: url in de QR-code
```

De eerste keer: geef de terminal toegang tot de camera (_Systeeminstellingen → Privacy en beveiliging → Camera_), en zet op de laptop meldingen uit (Niet storen), slaapstand en schermbeveiliging uit, en de Dock automatisch verbergen.

**Wat bezoekers zien:** geen HUD, geen minikaart, geen foutmeldingen en geen instellingen. Zolang niemand speelt, staat er _Lee slaapt. Scan de code en steek een kaars aan._ op de muur. Voor jezelf: open de projectie met `?debug` in de url (of druk **D**) voor de HUD en foutmeldingen, en de gsm-pagina met `?debug` voor het paneel _Test & instellingen_.

## Snel starten (ontwikkelen)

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
| `public/lee-game.js` | **De spellogica**: verhaal, kamers en hun fouten, climax, teksten, timers. Zonder tekenen of netwerk, dus volledig testbaar. Gedeeld door projectie en tests |
| `public/display.html` | Projectie: vijf scherven, kaarslicht en duisternis, de fouten met hun koude licht, de vonk, de climax, geluid (Web Audio, geen bestanden), debug-HUD, minikaart, QR-code |
| `public/admin.html` | Admin panel (`/admin`): status, waarden live aanpassen, testknoppen en ingrijpen, op gsm en laptop (zie [Admin panel](#admin-panel)) |
| `public/index.html` | Gsm: opening, automatisch kalibreren op de QR-code (geen richtstap), de vlam (koude gloed, jouw kleur, black-out), vasthouden en tikken, Lee's zinnen, eindscherm, touchpad-fallback, debugpaneel |
| `public/lee-math.js` | Kamerinstellingen (`ROOM`, in meter) + straalwiskunde, gedeeld door projectie, tracker en tests |
| `public/tracker.html`, `tracker-yolo/` | Trackers die de positie van elke bezoeker in de kamer bepalen (zie [Tracking](#tracking-waar-staat-iedereen)) |
| `tools/fx-bridge.js` | Zet de effecten (lamp, nachtlamp, bel) om in echte acties via een url per effect |
| `render.yaml` | Om de server online te zetten bij Render |
| `Dockerfile`, `deploy/` | Alternatief: de server op een eigen VPS (Docker Compose + Caddy) |
| `test/` | Automatische tests (zie [Testen](#testen)) |

## Bediening

### Gsm

1. **Opening**: drie zinnen verschijnen één voor één. Tik _Steek een kaars aan_ → vraagt toestemming voor de bewegingssensor (iOS), houdt het scherm wakker, verbindt.
2. **Geen richtstap**: wie tikt, staat met zijn gezicht naar de muur, waar hij net de QR-code scande (links onderaan de projectie). Die richting wordt automatisch "de QR-code" (enkel links-rechts; op-neer meet de gsm al t.o.v. de horizon). Houdt iemand zijn gsm plat, dan telt de bovenrand. Wat ernaast zit, vangt het meeschuiven aan de rand op. De kaars brandt meteen op de muur, en het verhaal begint.
3. **Spelen**: bovenaan de kamer, in het midden je vlam, daaronder Lee's twijfel over deze kamer, wat ze net zei en, enkel als je vastzit, een korte letterlijke uitleg.
   - **Vinger op de vlam laten liggen** = vasthouden: zo houd je je vlam op een fout.
   - **Tik** ergens op de vlam = tikken: enkel nodig om je kaars opnieuw aan te steken.
4. **Eindscherm** met je vlam in jouw kleur. _Nog eens_ begint opnieuw.
5. _Wijst je kaars ernaast? Opnieuw richten_: richt op de QR-code links op de muur en tik. Je voortgang blijft. Herladen mag ook: je houdt je id, kleur en voortgang.

**Gebaren van de browser staan uit tijdens het spelen**: knijpen om te zoomen (ook op iOS, dat `user-scalable=no` negeert), dubbeltikken, het vergrootglas en menu bij lang drukken, tekstselectie, scrollen en naar beneden trekken om te herladen. De pagina staat vast; enkel het debugpaneel scrollt nog (buiten de vlam). Je mag met meerdere vingers op de vlam drukken: je houdt vast zolang er minstens één vinger op ligt. Op Android gaat de pagina bij de start volledig scherm. Opent iemand de link in de browser van een app (Google-app, Instagram, …), dan vraagt het startscherm om Safari of Chrome te gebruiken: die app-browsers hebben vaak eigen gebaren op lang drukken.

Wat je vlam op de gsm doet, hoort bij het verhaal: ze krijgt een **koude gloed** (en de gsm trilt één keer) als je licht precies op een fout valt, **krimpt en flakkert** bij een foute gok, toont de **sleutel** zolang je hem hebt, **beeft** als je vasthoudt en Lee twijfelt, **buigt** tegen je beweging in, krijgt **jouw kleur** na de kapel, en gloeit op als Lee spreekt. Bij de **black-out** wordt het scherm zwart en blijft enkel je kaars over, groter. Gedoofd zie je een rookpluimpje.

### Projectie (toetsen)

| Toets | Wat |
|---|---|
| `F` | volledig scherm |
| `A` | geluid aan (na het openen één keer nodig) |
| `D` | debug-HUD en minikaart aan/uit |
| `Q` | QR-code aan/uit |
| `R` | spel resetten (iedereen terug naar de gang; het glasraam blijft) |
| `G` | glasraam en herstelde muur leegmaken (bv. 's ochtends voor de expo) |
| `O` | alle interactieve plekken omcirkelen, met de aim-assist als tweede cirkel |
| `L` | donkerte aan/uit (handig met `O`) |
| `+` / `-` | lamp groter / kleiner |
| `M` | minikaart |
| `E` | rand meeschuiven (straal-modus) |
| `1` – `5` | echt voorwerp testen zonder te spelen: tl / bel / nachtlamp / spot / lamp (aan-uit) |
| `B` | black-out testen: alle echte voorwerpen uit |

De HUD toont de stand van de echte voorwerpen, het glasraam, hoeveel bezoekers de muur al herstelden en de fase van de climax. Per speler: Hz, vertraging, kamer en stap, of de kaars uit is, hoeveel Lee twijfelt, of hij vasthoudt en zijn lampsnelheid `v` (schermbreedtes per seconde). Daaronder de laatste gebeurtenissen (wie wat uit welke kamer haalde, fx aan/uit, climax).

**Robuust tijdens de expo**

- De projectie bewaart de voortgang van alle spelers elke 2 s (localStorage). Herlaadt de projectie, dan speelt iedereen gewoon verder. Een gsm die posities stuurt maar die het spel niet kent, begint automatisch in de gang.
- Het glasraam en de herstelde muur worden bewaard tot je `G` drukt. Is het raam vol (21 stukjes), dan krijgt het oudste stukje de nieuwe kleur.

## Admin panel

Open **`/admin`** (bv. `https://lee.jouwdomein.be/admin`) op je gsm of op de laptop. Je hoeft niets aan de projectie te doen: alles gaat via de server.

- **Status:** is Lee wakker, de climax, welke kamers juist zijn, welke echte voorwerpen aan staan, het glasraam en elke speler (kamer, stap, hulpniveau, twijfel, laatste bericht, positie). Bovenaan: spelers, fx-brug, tracker, hoelang de server draait, fps. Onderaan het logboek.
- **Waarden:** schuifjes voor de lichtcirkel per kamer, de tijd tot Lee kiest, de hulp-timers, de climax, het volume, … Ze gelden meteen en blijven bewaard op de projectielaptop (localStorage `lee-admin-cfg`), ook na herladen. Een stip = aangepast; "standaard" zet één waarde terug, onderaan alles. De standaardwaarden blijven in `lee-game.js` (`CFG`) en in de `CFG` van `display.html`. Nieuwe waarde toevoegen: één regel in `ADMIN_FIELDS` bovenaan `display.html`.
- **Testen:** echte voorwerpen aan/uit, alles aan, black-out, een kamer hersteld tonen zonder te spelen, de stem (intro, einde), en op de muur: debug-info, plekken omcirkelen, donker, QR-code.
- **Mapping:** de beamer vult de muur niet exact (immersive room)? Sleep de vier hoeken van het beeld tot het op de muur zit waar het moet; het midden verplaatst alles. "Raster op de muur" toont een raster met de hoeken, zodat je ziet waar het beeld valt. Fijn bijstellen per hoek of alles samen met pijltjes (stap 1, 10 of 50 px), groter/kleiner, centreren. "Volledig scherm" zet de mapping terug. De mapping blijft bewaard op de projectielaptop (localStorage `lee-map`). Zet de projectie zelf eerst op volledig scherm (toets `F`, of `Start Lee.command`). **Daarna:** meet het gemapte beeld op de muur (niet het hele beamerbeeld) en zet die maten in `ROOM` (`lee-math.js`) en `tracker-yolo/room.json`, en herijk de tracker.
- **Ingrijpen:** geluid aanzetten, tracker herijken (de YOLO-tracker kalibreert opnieuw op de markers, zoals toets `S`), spel resetten, glasraam en muur leegmaken, projectie herladen, en per speler opnieuw laten beginnen of verwijderen (een spookspeler maakt zo een plaats vrij). Gevaarlijke knoppen vragen een tweede tik.

**Toegang.** Zet bij Render de omgevingsvariabele **`ADMIN_PIN`** (Environment → Add, bv. 6 cijfers). Het panel vraagt die één keer en onthoudt ze op dat toestel. Na 5 foute pogingen is een adres 5 minuten geblokkeerd. Zonder `ADMIN_PIN` werkt het panel enkel op de laptop zelf (`http://localhost:3000/admin`), nooit via een publieke url.

Op een gsm zie je één tabblad tegelijk (onderaan wisselen), op een laptop alles naast elkaar. De projectie stuurt enkel status (±3 keer per seconde) zolang er een admin panel openstaat.

## Aanpassen

Alles wat het spel bepaalt, staat bovenaan `public/lee-game.js`:

- **`CFG`**: alle tijden en afstanden. Bijvoorbeeld `fixS` (hoe lang vasthouden op een fout), `slitScale`/`beamScale` (gloed en bundel), `openNudgeMs`, `assist` (aim-assist), `hintRange` (vanaf waar je vlam het koude licht voelt), `fixedShowMs`, `climaxMs` (duur van elke fase van de climax), `restoreFull`, `helpMs`, `restAfterMs`.
- **`ROOMS`**: waar alles in elke scherf staat, in scherfcoördinaten (`u`, `v` van 0 tot 1, `r` = straal als fractie van de scherfbreedte). `wrong` is de fout in elke kamer (en `poort.klas` het lokaal achter de poort). Leg die op het geschilderde voorwerp zodra je `<kamer>-fout.jpg` hebt. Controleer met `L` + `O` op de projectie.
- **`TEXT`**: alle teksten op de gsm (`lee` = de twijfel per stap, `fixed` = wat Lee zegt na een fix, `task` = de uitleg als je vastzit, `climax`, `end`). De openingstekst staat in `public/index.html`.
- **`FX_OF`**: welk echt voorwerp bij welke kamer hoort.

In `public/display.html` staan bovenaan `CFG` (lampgrootte, donkerte, verhouding van de scherven, hoeveel groter de poort is, en `fxSide`: in welke richting de vonk vliegt, naar waar elk echt voorwerp in de zaal staat) en `SHARDS` (vorm en kanteling van elke scherf). De volgorde op de muur is links → rechts dezelfde als in het verhaal: gang, toren, slaapzaal, kapel, **poort** (finale, iets groter). Zo loopt het verhaal van links naar rechts over de muur. Er is geen kalibratiekruis meer: de QR-code links onderaan (onder de gang, waar het verhaal begint) is het richtpunt. De volgorde staat in `WALL` in `public/lee-game.js`.

### Eigen beelden

Alle beelden staan in `public/shards/`, staand, 1440 × 2000 px. Een beeld dat ontbreekt, tekent de projectie zelf als placeholder.

| Bestand | Wat |
|---|---|
| `<kamer>.jpg` | de **juiste** herinnering (toen, warm kaarslicht). Voor `gang`, `toren`, `slaapzaal`, `kapel`. |
| `<kamer>-fout.jpg` | **dezelfde** kamer, pixel voor pixel, met het voorwerp van nu erin en zijn koude licht. Zolang het ontbreekt, tekent de projectie een placeholder (tl, schoolbel, ventilator, digibord, badgelezer) met een koude gloed. |
| `poort.jpg` | de poort, dicht. Het slot in de deur (`ROOMS.poort.slot`) en de sleutel aan het bed in de slaapzaal (`ROOMS.slaapzaal.sleutel`) tekent de projectie zelf. `poort-fout.jpg` wordt niet meer gebruikt. |
| `poort-open.jpg` | open poort, erachter het klaslokaal van vandaag (heb je al). |
| `poort-toen.jpg` | open poort, erachter de kloosterbinnenplaats bij lantaarnlicht (zonder dit beeld: warm donker met twee vlammetjes). |

**Werkwijze:** maak eerst de juiste versie warm (het blauwe maanlicht in gang, toren en slaapzaal botst met "koud = fout"), en maak de foute versie door **enkel de plek van het voorwerp** te bewerken (inpainting). Zo liggen ze vanzelf op elkaar. Controleer met twee lagen op _Difference_: enkel het voorwerp en zijn gloed mogen oplichten. Zet daarna `ROOMS.<kamer>.wrong` op het geschilderde voorwerp (`L` + `O` op de projectie).

**Wat de projectie erbovenop tekent:** de duisternis met een lichtcirkel per kaars, de korte hulpflits bij lang vastzitten, de sleutel en het slot van de poort, het twijfelen (het beeld springt heen en weer tussen `-fout` en juist zolang iemand vasthoudt), de vonk naar het echte voorwerp, de vlammen op de geschilderde lonten (gang en kapel, als de kamer hersteld is), het slaan van de klok (toren), de kleuren in het glasraam (kapel), de gaten in de scherven (nog niet heel) en de climax.

**Kapel:** het raam heeft 21 stukjes glas. Hun hoekpunten staan in `ROOMS.kapel.panes`, en het aantal bezoekers dat het raam vult (`CFG.panes`) volgt daaruit. Wie de kapel herstelt, kleurt één stukje (van onder naar boven). De kleur ligt als tint over het geschilderde glas. Een nieuw kapelbeeld met een ander raam? Dan moet je `ROOMS.kapel.panes` opnieuw opmeten.

Niet meer gebruikt: `slaapzaal-open.jpg`, `poort-licht.jpg` en de oude `shard1-3.jpg`.

## Echte voorwerpen (fx-brug)

De projectie stuurt de echte voorwerpen als `{t:"fx", name, on}` naar de server, die ze doorgeeft aan een **fx-brug**:

- `tl`, `nachtlamp`, `spot`, `lamp`: een ding van vandaag zit ofwel in de herinnering, ofwel in de zaal. Het voorwerp gaat aan als iemand de fout uit die kamer haalt (gang, slaapzaal, kapel, poort) en weer uit zodra Lee die kamer vergeet (na `CFG.fixedShowMs`, of na `sharedFixMs`/`forgetOnEnterMs` als er iemand anders in die kamer speelt). Tijdens de climax staat alles aan tot de black-out; daarna blijft alles uit tot iemand een kamer opnieuw herstelt (vangnet: `CFG.fxOnMs`).
- `bel`: aan (en na 2,5 s uit) als iemand de schoolbel uit de toren haalt, en nog eens tijdens de overbelasting. Het geluid komt ook uit de projectielaptop.
- **Black-out**: alle voorwerpen krijgen tegelijk `on:false`.

```bash
npm run fx                                         # enkel loggen
node tools/fx-bridge.js tools/fx-config.json       # met jouw urls
```

Kopieer `tools/fx-config.example.json` naar `tools/fx-config.json` en vul per voorwerp een url in voor _aan_ en _uit_. Dat werkt met bijvoorbeeld een **Shelly**-stekker (`http://<ip>/relay/0?turn=on`) of een Arduino/ESP32 met een kleine webserver. Testen zonder hardware: toetsen `1` tot `5` en `B` op de projectie.

## Testen

```bash
npm test        # server, straalwiskunde, spellogica (21 scenario's) en fx-brug — geen browser nodig
npm run e2e     # end-to-end in een echte Chrome (zie hieronder)
```

**`test/game-test.js`** speelt het hele verhaal na met virtuele spelers: elke fout vinden en vasthouden (en dat tikken of ernaast schijnen niets doet), het koude licht dat sterker wordt naarmate je dichterbij komt, de echte voorwerpen per kamer, het glasraam, de poort met het lokaal, de volledige climax (alles aan, overbelasting, black-out, terug, einde), andere spelers die stilstaan tijdens de black-out, nooit twee climaxen tegelijk, Lee die vergeet als iemand binnenkomt, de lantaarn (gloed toont geen koud licht, bundel wel, geen hitte), Lee die vraagt de lantaarn te openen, je kaars die nooit dooft, de hulp bij vastlopen, de herstelde muur die telt, voortgang bewaren en terugzetten.

**`test/e2e.py`** start de server en opent in een headless Chrome de projectie en twee echte gsm-pagina's (op gsm-formaat, in touchpad-modus), plus een nep-gsm in straal-modus en een fx-brug. Het speelt het volledige verhaal en controleert 47 dingen, onder meer: alle kamers en Lee's zinnen op de gsm, de vlam die het koude licht voelt, elke fout vinden (ook met een nep-gsm in straal-modus), elk echt voorwerp bij de fx-brug, de climax tot en met de black-out (gsm zwart, alles uit) en de terugkeer, het eindscherm, het glasraam en de herstelde muur, een laatkomer voor wie Lee weer vergeet, snel zwaaien zonder dat je kaars dooft, de projectie en de gsm herladen, _Nog eens_, Lee die in slaap valt, en dat er geen JavaScript-fouten zijn. Screenshots komen in `test/screens/`.

**`test/slow-line.py`** zet een proxy tussen gsm en server die maar 800 B/s doorlaat met 150 ms vertraging, laat de gsm 30 s bewegen en meet hoe ver de lamp achterloopt. Moet onder 1 s blijven (vroeger liep dat op tot 6 s en meer). Draaien met `python3 test/slow-line.py`.

**`test/gestures.py`** stuurt echte aanrakingen naar de gsm-pagina (Chrome DevTools Protocol, gsm-scherm met touch): vasthouden en slepen over de vlam, een tweede vinger erbij en weer weg, lang drukken, knijpen, dubbeltikken (ook de Safari-variant: de tweede tik van een dubbeltik wordt geblokkeerd), contextmenu, tekstselectie, scrollen, en of een vingertik nog een kaars aansteekt. 26 controles. Draaien met `python3 test/gestures.py`.

**`test/bad-line.py`** zet `test/badline.js` tussen gsm en server: een mobiele lijn met vertraging, jitter en een dode verbinding. Controleert dat de projectie bij een ping van ±250-480 ms nog minstens 20 posities per seconde krijgt, en dat de gsm na een half-open verbinding (wifi ↔ 4G, iOS-scherm even uit) zelf opnieuw verbindt met dezelfde id. Draaien met `python3 test/bad-line.py`.

Eenmalig installeren: `pip install playwright && python -m playwright install chromium`. Een eigen Chrome gebruiken: `CHROME=/pad/naar/chrome npm run e2e`.

**Wat de tests niet kunnen nagaan**: alles wat een echte gsm vraagt (gyroscoop, iOS-toestemming, trillen, wake lock), het geluid, de echte trackers en de beleving. Daarvoor dient het speeltestprotocol hieronder.

## Speeltestprotocol (verhaal)

Laat testers spelen zonder uitleg. Noteer per tester: toestel, tijd per kamer (HUD-log), waar ze vastliepen, en wat ze erover zeggen.

1. **Opening**: lezen ze de drie zinnen? Weten ze wat ze moeten doen na het kalibreren?
2. **De regel**: zien ze in de gang meteen dat het koude, witte ding niet klopt? Hoe lang duurt het tot ze vasthouden?
3. **Vasthouden**: snappen ze dat ze hun vinger moeten laten liggen? Zien ze dat Lee twijfelt (het beeld flikkert)?
4. **De vonk**: kijken ze om naar het echte voorwerp dat aangaat? Leggen ze het verband met wat ze op de muur deden?
5. **Zoeken**: hoe lang zoeken ze per kamer (doel: gang ±20 s, de rest 30–45 s)? Gebruiken ze het gezoem? Is de lichtcirkel te groot of te klein? Openen ze het luikje zonder uitleg, en na hoeveel seconden? Scannen ze breed met dicht luikje en bekijken ze met open luikje, of zoeken ze met de bundel? Hoeveel foute gokken doen ze? Vinden ze de sleutel, en snappen ze dat die op hun gsm zit?
6. **Kijken ze naar hun gsm** tijdens het spelen, of enkel naar de muur?
7. **Poort**: verrast het lokaal achter de poort? Snappen ze dat dat ook "fout" is?
8. **Climax**: wat zeggen ze bij de black-out? Kijken ze naar hun gsm als enige licht? Begrijpen ze "beter, nog niet juist"?
9. **Samen**: twee of drie mensen tegelijk. Hoe vinden anderen het dat de black-out ook hun spel even stilzet?
10. **Totale tijd**: doel ±2 minuten. Welke kamer duurt te lang?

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
3. Bij het starten kijkt de bezoeker naar de QR-code (links onderaan de projectie); bij _Opnieuw richten_ richt hij erop. De projectie weet waar hij staat en rekent uit welke hoek dat zou moeten zijn: het verschil is de offset.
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
| `tracker-yolo/room.json`        | De maten van de projectie op de muur en van de kamer (meter). Gelijk houden met `ROOM` in `public/lee-math.js` |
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

**Kalibreren: niets op de vloer**

De camera ziet de projectie op de muur, en van die projectie kennen we de maten (`wallWidth`, `wallHeight`, `wallBottom`, `wallCenterX` in `room.json`, gelijk aan `ROOM` in `public/lee-math.js`). Daaruit rekent de tracker uit waar de camera hangt en hoe ze kijkt, en dus waar de vloer ligt.

1. Zorg dat de camera de **hele projectie** ziet, en de vloer waar mensen staan.
2. Druk **S** in het voorbeeldvenster, of start met `--auto-calib` (`start-lee.sh` doet dat bij elke start). De projectie toont even vier zwart-witte markers in de hoeken (± 2 s), de tracker vindt ze en de projectie gaat terug naar het spel.
3. De tracker meldt wat hij vond, ook in de HUD van de projectie (`?debug`), bijvoorbeeld: _Gekalibreerd (4/4 markers, fout 0,7 px). Camera op 2,72 m hoogte, 6,22 m van de muur._ **Klopt die hoogte en afstand ongeveer?** Dan is het goed. Het raster (G) ligt dan op de vloer.
4. De zoom van de webcam schat hij uit het perspectief van de muur. Nauwkeuriger: geef de hoogte van de camera mee (`--cam-height 2.7`, of `CAM_HEIGHT=2.7` in `start-lee.local`), of de diagonale kijkhoek uit de specificaties (`--fov 78`).

Worden de markers niet gevonden (te donker, te ver, een deel buiten beeld)? Druk **K** en klik de vier hoeken van het geprojecteerde beeld aan: linksboven, rechtsboven, rechtsonder, linksonder. Dat rekent op dezelfde manier. **ESC** stopt, de vorige kalibratie blijft dan gelden. Lukt het automatisch kalibreren bij het starten niet, dan probeert de tracker het om de 3 s opnieuw, en blijft intussen de vorige kalibratie gelden.

Voorwaarde: het geprojecteerde beeld moet precies de maten hebben uit `room.json` (meet het één keer op na het opstellen van de beamer).

De oude kalibratie met kruisjes op de vloer (**C**, op elk kruisje gaan staan) bestaat nog als terugval.

**Toetsen in het voorbeeldvenster**: `S` kalibreren op het scherm · `K` de hoeken van de projectie aanklikken · `C` oude kalibratie met kruisjes · `SPATIE` meten (C) of nieuw beeld (K) · `Backspace` vorige wissen · `ESC` kalibratie stoppen · `R` koppelingen wissen · `G` raster · `M` kleurmasker · `Q` stoppen.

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

1. **Eén persoon wandelt en richt**: kalibreer (S), loop het raster af en kijk of `x/z` in het venster klopt met de tape (verwacht: < 15 cm). Kalibreer de kaars op de gsm, wandel 2 m opzij en richt opnieuw op het kruis. Ligt de lamp er nog op?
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
| projectie → fx-brug | `fx {name, on}` | lamp / nachtlamp / bel |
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
7. **Precisie**: lukt het om de kleinste dingen (sleutel, slot, schoolbel) te raken en stil te houden?
8. **Trillen**: voel je de korte tik als je licht precies op een fout valt (Android)? Op iOS enkel de koude gloed.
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
