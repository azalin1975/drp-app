# DRP

Deelnemer & Sponsor Registratie Programma: een zelfstandige Windows 11-app voor het registreren van
deelnemers, transponders, inschrijvingen en sponsoren bij wielerwedstrijden.

DRP werkt zonder internet en zonder server. Elke pc heeft zijn eigen gegevens. Alleen voor het
controleren en downloaden van updates maakt de app verbinding met GitHub.

**Status:** in ontwikkeling. Wedstrijden en categorieën werken. Zie [docs/functies.md](docs/functies.md).

## Ontwikkelen

Nodig: Node.js 24.

    npm ci
    npm run dev          # app starten met live herladen
    npm test             # tests van de database
    npm run typecheck
    npm run build && node test/app.e2e.mjs

De Windows-installatie wordt door GitHub Actions gebouwd. Een tag zoals `v3.0.0` (gelijk aan de versie in
`package.json`) maakt een concept-release. De app biedt een update pas aan als die release is gepubliceerd.

## Geen echte gegevens

Deze repo is bedoeld om openbaar te zijn. Zet er nooit deelnemerslijsten, databases, wachtwoorden of de oude broncode in.

© 2013–2026 Wivani. Alle rechten voorbehouden.
