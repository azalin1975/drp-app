# Afspraken voor wie aan DRP werkt

De app, de documentatie en de commits zijn in het Nederlands. Zie [README.md](README.md) voor bouwen, testen en uitbrengen.

## Geen echte gegevens

Deze repo is openbaar. Zet er nooit deelnemerslijsten, databases, wachtwoorden of iets uit `archive/` in. Dat geldt ook
voor schermafbeeldingen: gebruik alleen verzonnen gegevens.

## Streepjescodes

`src/shared/barcode.ts` beschrijft wat er op een licentie staat. De camera wordt getest met een nagebootst beeld uit
`test/camera.mjs`; daarvoor is geen echte camera nodig. `test/beelden.ts` tekent bewogen, onscherpe, scheve en donkere
beelden. Pas je `src/renderer/src/blurred.ts` aan, dan mag er nooit een verkeerde code uitkomen: liever niets dan fout.

## Versleuteling

`src/main/key.ts` maakt en bewaart de sleutel, `src/main/cipher.ts` versleutelt de database en `src/main/backup.ts` de
back-ups. `test/versleuteling.test.ts` zoekt in de ruwe bestanden naar leesbare gegevens.

- Verander nooit hoe de sleutel wordt afgeleid of hoe het bestand is opgebouwd zonder de oude vorm te blijven lezen. Anders
  zijn de gegevens en back-ups van gebruikers onleesbaar.
- Zet de sleutel nooit in logs of foutmeldingen. Alleen de naam van vier tekens mag zichtbaar zijn.
- Is de sleutel niet op te halen, dan gaat DRP op slot. Maak dan nooit vanzelf een nieuwe sleutel of database.
- Schrijf persoonsgegevens niet naar tijdelijke bestanden. Moet een leesbaar bestand weg, gebruik dan `wipe`.

## Uitleg in de app

Elk scherm, elk venster en elk onderdeel heeft een vraagteken met uitleg. Alle teksten staan in `src/renderer/src/help.tsx`.

- Een nieuwe `Page` of `FormDialog` heeft altijd een `help`-onderwerp nodig. Zet bij een los onderdeel een `HelpButton`.
- Verandert er iets in een scherm, werk dan in dezelfde wijziging de uitleg bij.
- `test/app.e2e.mjs` opent en sluit elke uitleg. Een tekst die nergens te openen is, laat de test mislukken.

## Handleiding

De handleiding bouwt voort op "DRP-handleiding compleet.doc" van Wim van Niel. Houd de opzet en toon aan: korte,
genummerde stappen, met rood voor wat je aanklikt.

- `docs/handleiding/DRP-handleiding.docx` is de bron. Pas teksten daar aan.
- `docs/handleiding/DRP-handleiding.pdf` wordt daarvan gemaakt. Wijzig de pdf nooit los en commit ze altijd samen.
- Verandert er iets in de app dat de gebruiker ziet, werk dan in dezelfde wijziging de tekst en de schermafbeeldingen bij.
- Controleer vóór elke nieuwe release of de handleiding nog klopt. Pas bij een wijziging ook de datum aan (voorblad,
  voettekst en slot).
- Elke release op GitHub krijgt de pdf mee als `DRP-handleiding-<versie>.pdf`. De job `release` in
  `.github/workflows/build.yml` doet dat. Ontbreekt de pdf, dan mislukt de release.

Bijwerken, met LibreOffice geïnstalleerd:

    npm run build
    xvfb-run -a -s "-screen 0 2600x1800x24" node test/handleiding.mjs
    python3 docs/handleiding/bijwerken.py

De eerste twee regels maken de schermafbeeldingen in `docs/handleiding/schermen`. De laatste zet ze in het Word-bestand en
maakt de pdf. Is alleen de tekst gewijzigd, dan is de laatste regel genoeg.

Een nieuwe afbeelding voeg je eerst in Word in, met de bestandsnaam (zoals `deelnemers.png`) als titel van de alternatieve
tekst. Daaraan herkent het script welke afbeelding het moet vervangen. Verschuiven er hoofdstukken, werk dan in Word of
LibreOffice de inhoudsopgave bij. Bekijk de pdf voordat je commit.
