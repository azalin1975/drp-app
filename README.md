# DRP

Deelnemer & Sponsor Registratie Programma: een zelfstandige app voor Windows 11 en Ubuntu 26.04, voor het registreren van
deelnemers, transponders, inschrijvingen en sponsoren bij wielerwedstrijden.

DRP werkt zonder internet en zonder server. Elke pc heeft zijn eigen gegevens. Alleen voor het
controleren en downloaden van updates maakt de app verbinding met GitHub.

**Status:** in ontwikkeling. Wedstrijden, deelnemers, transponders, inschrijvingen, sponsoren en back-up werken. Zie [docs/functies.md](docs/functies.md).

## Ontwikkelen

Nodig: Node.js 24.

    npm ci
    npm run dev          # app starten met live herladen
    npm test             # tests van database, import en export
    npm run typecheck
    npm run build && node test/app.e2e.mjs

GitHub Actions bouwt en test de installatie voor Windows (`.exe`) en Ubuntu (`.deb`).

Een versie uitbrengen: verhoog de versie in `package.json`, zet die op `main` en kies op GitHub bij Actions,
"Bouwen en testen", voor "Run workflow". GitHub bouwt en test dan opnieuw, publiceert de release en laat een oudere
versie zichzelf bijwerken als controle.

## Installeren op Ubuntu

    sudo apt install ./DRP-Setup-<versie>.deb

Daarna staat DRP tussen de andere apps. Een update installeert DRP zelf; Ubuntu vraagt dan om je wachtwoord.

## Geen echte gegevens

Deze repo is bedoeld om openbaar te zijn. Zet er nooit deelnemerslijsten, databases, wachtwoorden of de oude broncode in.

Opgedragen aan Willem van Niel, overleden op 4 april 2023.

© Alex van Niel. Alle rechten voorbehouden.
