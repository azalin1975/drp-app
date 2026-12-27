# DRP

Deelnemer & Sponsor Registratie Programma: een zelfstandige app voor Windows 11 en Ubuntu 26.04, voor het registreren van
deelnemers, transponders, inschrijvingen en sponsoren bij wielerwedstrijden.

DRP werkt zonder internet en zonder server. Elke pc heeft zijn eigen gegevens. Alleen voor het
controleren en downloaden van updates maakt de app verbinding met GitHub.

## Versleuteling

De database en de back-ups zijn versleuteld met AES-256 (het formaat van SQLCipher 4). Elke installatie maakt bij de eerste
start een eigen sleutel. Die staat in de beveiligde opslag van Windows of in de sleutelhanger van Ubuntu. Met de
herstelsleutel uit **Over DRP** open je een back-up op een andere pc. Zonder sleutelhanger staat de sleutel in een bestand
naast de database; dan zijn alleen de back-ups beschermd. Geëxporteerde lijsten zijn niet versleuteld.

**Status:** in ontwikkeling. Wedstrijden, deelnemers, transponders, inschrijvingen, sponsoren en back-up werken. Zie [docs/functies.md](docs/functies.md).

## Handleiding

De handleiding staat in [docs/handleiding](docs/handleiding) als [pdf](docs/handleiding/DRP-handleiding.pdf) en als
[Word-bestand](docs/handleiding/DRP-handleiding.docx). De pdf staat ook bij elke nieuwe release.

## Ontwikkelen

Nodig: Node.js 24.

    npm ci
    npm run dev          # app starten met live herladen
    npm test             # tests van database, import en export
    npm run typecheck
    npm run build && node test/app.e2e.mjs

GitHub Actions bouwt en test de installatie voor Windows (`.exe`) en Ubuntu (`.deb`).

Een versie uitbrengen: verhoog de versie in `package.json` en zet die op `main`. Als alle tests slagen, publiceert
GitHub de release vanzelf en laat het een oudere versie zichzelf bijwerken als controle. Zonder nieuw versienummer
verandert er niets aan de releases.

## Installeren op Ubuntu

    sudo apt install ./DRP-Setup-<versie>.deb

Daarna staat DRP tussen de andere apps. Een update installeert DRP zelf; Ubuntu vraagt dan om je wachtwoord.

## Geen echte gegevens

Deze repo is bedoeld om openbaar te zijn. Zet er nooit deelnemerslijsten, databases, wachtwoorden of de oude broncode in.

Opgedragen aan Willem van Niel, overleden op 4 april 2023.

© Alex van Niel. Alle rechten voorbehouden.
