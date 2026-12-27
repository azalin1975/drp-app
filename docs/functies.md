# Functies uit DRP 2.2.1

Dit is de lijst waaraan de nieuwe app moet voldoen. `[x]` is klaar in de nieuwe app.

## Wedstrijden en categorieën (stap 1)
- [x] Wedstrijd maken, bewerken en verwijderen (titel, datum, maximum aantal sponsoren)
- [x] Volgorde van wedstrijden wijzigen
- [x] Categorie maken, bewerken en verwijderen (titel, alias met alleen a-z, 0-9 en streepjes)
- [x] Nieuw: melding bij een dubbele combinatie van titel en alias
- [ ] Wedstrijden sorteren op kolom (de deelnemerslijst kan dit al)
- [x] Sponsoren boven een verlaagd maximum uit de premieseries halen (stap 3)

## Deelnemers (stap 2)
- [x] Overzicht met één zoekveld voor naam, woonplaats, bondslidnummer, licentienummer, UCI-ID, UCI-code, barcode en transponder (`%` als wildcard)
- [x] Deelnemer maken, bewerken en verwijderen
- [x] District, afdeling, meerdere verenigingen (geïmporteerd of zelf toegevoegd)
- [x] Licentie en basislicentie per jaar; de meest recente wordt getoond
- [x] CSV-import; scheidingsteken, kopregel en tekenset worden automatisch herkend; bestaande deelnemers worden bijgewerkt
- [x] Bij import verdwijnen geïmporteerde transponders en verenigingen die niet meer in het bestand staan (verenigingen: nieuw)
- [x] Naam en datum van de laatste import tonen
- [x] Nieuw: ook bestanden zonder kolom `uci_id` importeren (2.2.1 weigert die, waaronder de lijst uit 2014)

## Transponders (stap 2)
- [x] Typen: geïmporteerd, dummy, huur, overig en eigen
- [x] Codecontrole: dummy `GT-00000`, overige `[B-Z][A-Z]-00000`
- [x] Volgende dummycode voorstellen
- [x] Huurtransponder toewijzen, vrijgeven, of alles tegelijk vrijgeven
- [x] Transponder in- en uitschakelen, verwijderen, alle dummy's verwijderen
- [x] Huur en dummy zijn uniek; overig en eigen mogen bij meerdere deelnemers staan

## Inschrijvingen (stap 2)
- [x] Inschrijven per wedstrijd en categorie, met zoeken of barcode scannen
- [x] Nieuw: streepjescodes en QR-codes scannen met de camera, ook in de deelnemerslijst
- [x] Nieuw: de licentie van een nieuwe deelnemer scannen, zodat die later met dezelfde pas te vinden is
- [x] Volgend rugnummer voorstellen en controleren of het vrij is binnen de categorie
- [x] Een deelnemer kan één keer per categorie worden ingeschreven
- [x] Extra transponder koppelen en deelnemer bewerken vanuit de inschrijving
- [x] Tabbladen per categorie met aantallen; selectie verwijderen
- [x] Export van alles, één categorie of een selectie, met toevoeging aan de bestandsnaam
- [x] Indelingen: MyLaps veldrit, MyLaps criterium, printlijst, algemeen en eigen kolommen
- [x] Formaten: CSV, Excel en PDF

## Sponsoren (stap 3)
- [x] Sponsor maken, bewerken en verwijderen (bedrijf, locatie, slogan, bedrag, contactpersoon)
- [x] Bijdragen per wedstrijd en categorie; alle sponsoren in één keer toevoegen
- [x] Premieseries per bijdrage, met het maximum van de wedstrijd
- [x] Premielijst als PDF: per categorie en serie een pagina, sponsoren op bedrag; `\n` als regeleinde

## Algemeen
- [x] Versie- en databaseversie tonen, updates controleren
- [x] Back-up en herstel (stap 3, nieuw)
- [x] Nieuw: database en back-ups versleuteld, met een eigen sleutel per installatie en een herstelsleutel
- [x] Nieuw: uitleg achter een vraagteken op elk scherm en in elk venster
- [x] Nieuw: startscherm met de eerstvolgende wedstrijd en de eerste stappen

## Fouten in 2.2.1 die niet mee overgaan
- `install.sql` mist een backtick bij `idx_uciid`, waardoor een nieuwe installatie mislukt.
- Bij een eigen export blijft de kolom barcode leeg (`==` in plaats van `=`).
- Bij een sponsor worden postcode, woonplaats en telefoon niet goed opgeslagen: die velden heten alle drie `contact_address`.
- Een eigen vereniging verwijderen bij één deelnemer verwijdert die bij alle deelnemers.
- Tweede en derde transponder kregen in de MyLaps-export een spatie ervoor.
- Een deelnemer verwijderen verwijderde ook de huurtransponder; die komt nu weer vrij.
