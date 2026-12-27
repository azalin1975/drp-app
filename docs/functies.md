# Functies uit DRP 2.2.1

Dit is de lijst waaraan de nieuwe app moet voldoen. `[x]` is klaar in de nieuwe app.

## Wedstrijden en categorieën (stap 1)
- [x] Wedstrijd maken, bewerken en verwijderen (titel, datum, maximum aantal sponsoren)
- [x] Volgorde van wedstrijden wijzigen
- [x] Categorie maken, bewerken en verwijderen (titel, alias met alleen a-z, 0-9 en streepjes)
- [x] Nieuw: melding bij een dubbele combinatie van titel en alias
- [ ] Lijsten sorteren op kolom
- [ ] Sponsoren boven een verlaagd maximum uit de premieseries halen (stap 3)

## Deelnemers (stap 2)
- [ ] Overzicht met zoeken op bondslidnummer, licentienummer, barcode, licentiejaar, voornaam en achternaam (`%` als wildcard)
- [ ] Deelnemer maken, bewerken en verwijderen
- [ ] District, afdeling, meerdere verenigingen (geïmporteerd of zelf toegevoegd)
- [ ] Licentie en basislicentie per jaar; de meest recente wordt getoond
- [ ] CSV-import met keuze van scheidingsteken, tekstteken en kopregel; bestaande deelnemers worden bijgewerkt
- [ ] Bij import verdwijnen geïmporteerde transponders die niet meer in het bestand staan
- [ ] Naam en datum van de laatste import tonen
- [ ] Nieuw: ook bestanden zonder kolom `uci_id` importeren (2.2.1 weigert die, waaronder de lijst uit 2014)

## Transponders (stap 2)
- [ ] Typen: geïmporteerd, dummy, huur, overig en eigen
- [ ] Codecontrole: dummy `GT-00000`, overige `[B-Z][A-Z]-00000`
- [ ] Volgende dummycode voorstellen
- [ ] Huurtransponder toewijzen, vrijgeven, of alles tegelijk vrijgeven
- [ ] Transponder in- en uitschakelen, verwijderen, alle dummy's verwijderen
- [ ] Huur en dummy zijn uniek; overig en eigen mogen bij meerdere deelnemers staan

## Inschrijvingen (stap 2)
- [ ] Inschrijven per wedstrijd en categorie, met zoeken of barcode scannen
- [ ] Volgend rugnummer voorstellen en controleren of het vrij is binnen de categorie
- [ ] Een deelnemer kan één keer per categorie worden ingeschreven
- [ ] Extra transponder koppelen en deelnemer bewerken vanuit de inschrijving
- [ ] Tabbladen per categorie met aantallen; selectie verwijderen
- [ ] Export van alles, één categorie of een selectie, met toevoeging aan de bestandsnaam
- [ ] Indelingen: MyLaps veldrit, MyLaps criterium, printlijst, algemeen en eigen kolommen
- [ ] Formaten: CSV, Excel en PDF

## Sponsoren (stap 3)
- [ ] Sponsor maken, bewerken en verwijderen (bedrijf, locatie, slogan, bedrag, contactpersoon)
- [ ] Bijdragen per wedstrijd en categorie; alle sponsoren in één keer toevoegen
- [ ] Premieseries per bijdrage, met het maximum van de wedstrijd
- [ ] Premielijst als PDF: per categorie en serie een pagina, sponsoren op bedrag; `\n` als regeleinde

## Algemeen
- [x] Versie- en databaseversie tonen, updates controleren
- [ ] Back-up en herstel (stap 3, nieuw)

## Fouten in 2.2.1 die niet mee overgaan
- `install.sql` mist een backtick bij `idx_uciid`, waardoor een nieuwe installatie mislukt.
- Bij een eigen export blijft de kolom barcode leeg (`==` in plaats van `=`).
- Bij een sponsor worden postcode, woonplaats en telefoon niet goed opgeslagen: die velden heten alle drie `contact_address`.
- Een eigen vereniging verwijderen bij één deelnemer verwijdert die bij alle deelnemers.
