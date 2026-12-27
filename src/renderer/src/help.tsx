import { CircleHelp } from 'lucide-react'
import { type ReactNode, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface Topic {
  title: string
  body: ReactNode
}

/** Uitleg per veld of knop: steeds een naam met de tekst die erbij hoort. */
function Terms({ items }: { items: [string, ReactNode][] }) {
  return <dl>{items.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
}

/** Alle helpteksten van DRP. Verandert een scherm, pas dan hier de uitleg aan. */
const topics = {
  start: {
    title: 'Zo werkt DRP',
    body: (
      <>
        <p>Met DRP schrijf je deelnemers in voor wielerwedstrijden. Je maakt er ook het bestand voor MyLaps mee en de premielijst voor de sponsoren.</p>
        <p>Elke keer dat je DRP opent, begin je op het scherm <b>Start</b>.</p>
        <h3>Eenmalig klaarzetten</h3>
        <ol>
          <li>Lees bij <b>Deelnemers</b> de deelnemerslijst van de KNWU in met <b>Importeren</b>.</li>
          <li>Maak bij <b>Categorieën</b> de categorieën waarin gestart wordt. Ze gelden voor alle wedstrijden.</li>
          <li>Zet bij <b>Transponders</b> de huurtransponders van de organisatie in de lijst.</li>
        </ol>
        <h3>Per wedstrijd</h3>
        <ol>
          <li>Klik bij <b>Transponders</b> op <b>Alle huur vrijgeven</b>, zodat je ze opnieuw kunt uitdelen.</li>
          <li>Maak bij <b>Wedstrijden</b> de wedstrijd aan.</li>
          <li>Klik bij de wedstrijd op <b>Inschrijvingen</b> en scan of zoek de deelnemers.</li>
          <li>Klik daarna op <b>Exporteren</b> voor het MyLaps-bestand of een lijst om af te drukken.</li>
          <li>Zijn er sponsoren? Verdeel ze dan bij <b>Premies</b> over de premieseries.</li>
          <li>Maak na afloop een back-up bij <b>Over DRP</b>. Bewaar de eerste keer ook de herstelsleutel.</li>
        </ol>
        <h3>Goed om te weten</h3>
        <ul>
          <li>DRP werkt zonder internet. Alle gegevens staan alleen op deze pc, versleuteld.</li>
          <li>Op elk scherm en in elk venster staat een vraagteken. Klik erop voor uitleg over dat onderdeel.</li>
          <li>Je sluit de uitleg met de knop <b>Sluiten</b> of met Esc. Wat je al had ingevuld, blijft staan.</li>
        </ul>
      </>
    )
  },
  home: {
    title: 'Startscherm',
    body: (
      <>
        <p>Hier begin je als je DRP opent. Je komt er altijd terug met <b>Start</b> in het menu.</p>
        <Terms items={[
          ['Zo begin je', 'De stappen die je nog moet doen voordat je kunt inschrijven. Een vinkje betekent dat de stap klaar is. Is alles klaar, dan verdwijnt deze lijst.'],
          ['Eerstvolgende wedstrijd', 'De eerste wedstrijd vanaf vandaag. Is er geen nieuwe wedstrijd, dan zie je de laatste die geweest is.'],
          ['Inschrijvingen', 'Opent deze wedstrijd om deelnemers in te schrijven en lijsten te exporteren.'],
          ['Premies', 'Opent de verdeling van de sponsoren over de premieseries van deze wedstrijd.'],
          ['Direct naar', 'De onderdelen van DRP, met het aantal dat er nu in staat. Dit verschijnt als alle stappen klaar zijn.']
        ]} />
        <p>Bij <b>Losse transponders</b> tellen de transponders uit de deelnemerslijst van de KNWU niet mee. Die zie je bij de deelnemer.</p>
        <p className="tip"><b>Tip:</b> klopt de wedstrijd niet? DRP kijkt naar de datum. Die wijzig je bij <b>Wedstrijden</b> met het potlood.</p>
      </>
    )
  },
  competitions: {
    title: 'Wedstrijden',
    body: (
      <>
        <p>Hier staan al je wedstrijden. Vanuit dit scherm ga je naar de inschrijvingen en de premies van een wedstrijd.</p>
        <Terms items={[
          ['Nieuwe wedstrijd', 'Maakt een wedstrijd aan. Hij komt onderaan de lijst.'],
          ['Inschrijvingen', 'Opent de wedstrijd om deelnemers in te schrijven en lijsten te exporteren. Klikken op de naam van de wedstrijd doet hetzelfde.'],
          ['Premies', 'Opent de verdeling van de sponsoren over de premieseries.'],
          ['Pijltjes', 'Zetten de wedstrijd een plaats hoger of lager. De volgorde is alleen voor jouw gemak en verandert niets aan de wedstrijd zelf.'],
          ['Potlood', 'Wijzigt de titel, de datum of het maximum aantal sponsoren.'],
          ['Prullenbak', 'Verwijdert de wedstrijd met alle inschrijvingen en premies.']
        ]} />
        <p>Achter elke wedstrijd zie je hoeveel inschrijvingen en sponsoren er al zijn.</p>
        <p className="tip"><b>Tip:</b> geef vóór een nieuwe wedstrijd eerst de huurtransponders vrij bij <b>Transponders</b>.</p>
      </>
    )
  },
  competition: {
    title: 'Wedstrijd invullen',
    body: (
      <>
        <Terms items={[
          ['Titel', 'De naam van de wedstrijd. Deze is verplicht en komt op de printlijst en in de naam van elk bestand dat je exporteert.'],
          ['Datum', 'De dag van de wedstrijd. Ook de datum komt in de bestandsnaam.'],
          ['Maximum aantal sponsoren', 'Hoeveel sponsoren er per categorie in één premieserie mogen staan. Laat 0 staan als er geen maximum is.']
        ]} />
        <h3>Voorbeeld van het maximum</h3>
        <p>Vul je 3 in, dan kunnen bij de Junioren drie sponsoren in serie 1 staan, drie in serie 2, enzovoort. Bij de Nieuwelingen begint de telling opnieuw.</p>
        <h3>Het maximum later verlagen</h3>
        <p>Zitten er dan te veel sponsoren in een serie, dan haalt DRP de laatst gewijzigde sponsoren uit die serie. Wie er het langst in staat, blijft staan. Controleer daarna de verdeling bij <b>Premies</b>.</p>
      </>
    )
  },
  competitionRemove: {
    title: 'Wedstrijd verwijderen',
    body: (
      <>
        <p>Met de wedstrijd verdwijnen ook alle inschrijvingen, de rugnummers en de verdeling van de premies.</p>
        <p>De deelnemers, hun transponders, de categorieën en de sponsoren blijven bestaan. Huurtransponders blijven bij de deelnemer staan totdat je ze vrijgeeft.</p>
        <p className="tip"><b>Let op:</b> dit kun je niet ongedaan maken. Heb je de gegevens misschien nog nodig, exporteer dan eerst de inschrijvingen of maak een back-up bij <b>Over DRP</b>.</p>
      </>
    )
  },
  categories: {
    title: 'Categorieën',
    body: (
      <>
        <p>Een categorie is een groep waarin deelnemers starten, zoals Nieuwelingen, Junioren of Elite. Je maakt ze één keer aan en gebruikt ze daarna bij elke wedstrijd.</p>
        <Terms items={[
          ['Nieuwe categorie', 'Voegt een categorie toe.'],
          ['Alias in MyLaps', 'De korte naam die in het MyLaps-bestand voor veldrit komt.'],
          ['Aantal inschrijvingen', 'Het totaal over alle wedstrijden samen.'],
          ['Potlood', 'Wijzigt de titel of de alias. De wijziging geldt meteen voor alle wedstrijden, ook de oude.'],
          ['Prullenbak', 'Verwijdert de categorie, met de inschrijvingen en premies erin.']
        ]} />
        <p>De lijst staat op alfabet. Rugnummers worden per categorie geteld: rugnummer 1 mag dus in elke categorie voorkomen.</p>
      </>
    )
  },
  category: {
    title: 'Categorie invullen',
    body: (
      <>
        <Terms items={[
          ['Titel', 'De volledige naam, zoals Nieuwelingen. Die zie je in DRP, op de printlijst en op de premielijst.'],
          ['Alias', 'Een korte naam voor MyLaps, zoals nwl. Bij de indeling MyLaps veldrit komt deze in de kolom Class.']
        ]} />
        <h3>Regels voor de alias</h3>
        <ul>
          <li>Een alias bestaat uit kleine letters, cijfers en streepjes. DRP past andere tekens zelf aan: Elite / Beloften wordt elite-beloften.</li>
          <li>Laat je het vak leeg, dan maakt DRP de alias van de titel.</li>
          <li>Twee categorieën met dezelfde titel én dezelfde alias kan niet.</li>
        </ul>
        <p>In het bestand voor MyLaps begint de alias met een hoofdletter, bijvoorbeeld Nwl.</p>
      </>
    )
  },
  categoryRemove: {
    title: 'Categorie verwijderen',
    body: (
      <>
        <p>Een categorie geldt voor alle wedstrijden. Verwijder je hem, dan verdwijnen bij álle wedstrijden de inschrijvingen en premies in deze categorie, ook bij wedstrijden die al geweest zijn.</p>
        <p>De deelnemers en sponsoren zelf blijven bestaan.</p>
        <p className="tip"><b>Tip:</b> klopt alleen de naam niet? Klik dan op Annuleren en wijzig de categorie met het potlood. De inschrijvingen blijven dan staan.</p>
      </>
    )
  },
  participants: {
    title: 'Deelnemers',
    body: (
      <>
        <p>Hier staan alle renners die DRP kent, of ze nu uit de lijst van de KNWU komen of door jou zijn toegevoegd. Inschrijven voor een wedstrijd doe je bij <b>Wedstrijden</b>.</p>
        <h3>Zoeken</h3>
        <ul>
          <li>Zoek op naam, woonplaats, bondslidnummer, licentienummer, UCI-ID, UCI-code, barcode of transponder.</li>
          <li>Van een naam, woonplaats, UCI-code of transponder is een deel genoeg. Andere nummers en barcodes typ je helemaal.</li>
          <li>Typ meer woorden om preciezer te zoeken: <i>jansen utrecht</i> vindt alleen renners bij wie allebei voorkomen.</li>
          <li>Hoofdletters en accenten maken niet uit: <i>jose</i> vindt ook José.</li>
          <li>Met <b>Scannen met camera</b> zoek je op de streepjescode van een licentie. Met een barcodescanner klik je eerst in het zoekvak.</li>
          <li>Een procentteken staat voor willekeurige tekens: <i>jan%en</i> vindt Jansen en Janssen.</li>
        </ul>
        <h3>De lijst</h3>
        <Terms items={[
          ['Sorteren', 'Klik op Bondslidnr., Naam, Woonplaats of UCI-code. Klik nog een keer om de volgorde om te draaien.'],
          ['Licentie', 'Het nummer en het jaar van de nieuwste licentie.'],
          ['Transponders', 'Alleen de transponders die ingeschakeld zijn.'],
          ['Vorige en Volgende', 'De lijst toont 50 deelnemers per keer.'],
          ['Laatste import', 'Welk bestand het laatst is ingelezen, en wanneer.']
        ]} />
        <p>Klik op een naam om de gegevens te bekijken of te wijzigen.</p>
        <h3>Deelnemers toevoegen</h3>
        <p>Met <b>Importeren</b> lees je een hele lijst in. DRP laat eerst zien wat erin staat, dus je kunt altijd nog annuleren. Met <b>Nieuwe deelnemer</b> voeg je één renner met de hand toe.</p>
        <h3>Eisen aan het bestand</h3>
        <ul>
          <li>Het is een csv-bestand. Het scheidingsteken herkent DRP zelf: puntkomma, komma of tab.</li>
          <li>De eerste regel bevat de kolomkoppen. De volgorde maakt niet uit.</li>
          <li>Verplicht zijn <i>bondslidnummer</i>, <i>voornaam</i> en <i>achternaam</i>.</li>
          <li>Mogen ontbreken: <i>tussenvoegsel</i>, <i>woonplaats</i>, <i>uci_id</i>, <i>ucicode</i>, <i>licentienummer</i>, <i>licentiejaar</i>, <i>licentie_barcode</i>, <i>licentieomschrijving</i>, <i>basis_barcode</i>, <i>district</i>, <i>afdeling</i>, <i>verenigingen</i> en <i>chips</i>.</li>
        </ul>
      </>
    )
  },
  import: {
    title: 'Deelnemers importeren',
    body: (
      <>
        <p>DRP heeft het bestand bekeken, maar nog niets gewijzigd. Klopt het aantal deelnemers, klik dan op <b>Importeren</b>.</p>
        <h3>Wat er gebeurt</h3>
        <ul>
          <li>Nieuwe deelnemers worden toegevoegd.</li>
          <li>Deelnemers die al in DRP staan, worden bijgewerkt. DRP herkent ze aan het bondslidnummer. Een naam of woonplaats die je zelf had aangepast, wordt daarbij vervangen.</li>
          <li>Deelnemers die niet in het bestand staan, blijven gewoon bestaan. Dat geldt dus ook voor renners die je zelf hebt toegevoegd.</li>
          <li>Transponders en verenigingen uit een vorige import verdwijnen als ze bij die deelnemer niet meer in het bestand staan. Wat je zelf hebt toegevoegd, blijft.</li>
          <li>Inschrijvingen veranderen niet.</li>
        </ul>
        <h3>Meldingen in dit venster</h3>
        <Terms items={[
          ['Regels worden overgeslagen', 'Daar ontbreekt het bondslidnummer of de achternaam.'],
          ['Kolommen ontbreken', 'Die gegevens blijven bij bestaande deelnemers zoals ze waren. Mist er een kolom die je wel verwacht, controleer dan of je het goede bestand hebt.']
        ]} />
        <p>Gaat er tijdens het inlezen iets mis, dan verandert er niets aan je gegevens.</p>
        <p className="tip"><b>Let op:</b> het bestand bevat persoonsgegevens. Bewaar het niet langer dan nodig en deel het niet zomaar.</p>
      </>
    )
  },
  participant: {
    title: 'Gegevens van een deelnemer',
    body: (
      <>
        <p>Bovenaan staan de persoonlijke gegevens. Klik na een wijziging op <b>Opslaan</b>. Ga je terug zonder op te slaan, dan gaat de wijziging verloren.</p>
        <Terms items={[
          ['Voornaam en achternaam', 'Allebei verplicht. Een tussenvoegsel zet je in het eigen vak, dan klopt het sorteren op achternaam.'],
          ['Bondslidnummer', 'Verplicht en voor elke deelnemer anders. Hieraan herkent DRP de renner bij een import. Verander je het nummer, dan blijven inschrijvingen, licenties en transponders gekoppeld.'],
          ['UCI-code', 'De code met landafkorting, zoals NED20000110.'],
          ['UCI-ID', 'Het internationale nummer van de renner. Alleen cijfers, zonder spaties.'],
          ['Woonplaats', 'Komt op de printlijst en in het MyLaps-bestand.'],
          ['District en afdeling', 'Kies uit de lijst of typ een nieuwe naam. Je mag ze leeg laten.']
        ]} />
        <h3>De licentie scannen</h3>
        <p>Bij een nieuwe deelnemer kun je de streepjescode van de licentie meteen meenemen. Klik op <b>Scannen met camera</b>, of klik in het vak <b>Barcode van de licentie</b> en gebruik een barcodescanner. Daarna vind je de renner terug door dezelfde pas te scannen. DRP bewaart de code als basislicentie; bij <b>Licenties</b> kun je dat later aanpassen. Het bondslidnummer typ je zelf.</p>
        <h3>Transponders, licenties en verenigingen</h3>
        <p>Deze onderdelen verschijnen zodra de deelnemer is opgeslagen. Wijzigingen daarin worden meteen bewaard, ook zonder op Opslaan te klikken. Elk onderdeel heeft een eigen vraagteken met uitleg.</p>
        <h3>Een renner zonder bondslidnummer</h3>
        <p>Vul dan zelf een nummer in dat nog niet bestaat. DRP waarschuwt als het al in gebruik is. Kies een nummer dat de KNWU niet gebruikt, anders wordt de renner bij een volgende import overschreven.</p>
      </>
    )
  },
  scan: {
    title: 'Streepjescode scannen',
    body: (
      <>
        <p>Met de camera van je laptop of een losse webcam lees je de streepjescode van een licentie. Alle gangbare streepjescodes werken, en ook QR-codes. Een aparte barcodescanner is dan niet nodig, maar die kun je ook gewoon blijven gebruiken.</p>
        <ol>
          <li>Houd de licentie voor de camera, met de hele code groot in beeld.</li>
          <li>DRP leest de code vanzelf en sluit dit venster. De pas mag een beetje bewegen, scheef staan of ondersteboven zijn.</li>
        </ol>
        <h3>De code wordt niet gelezen</h3>
        <ul>
          <li>Houd de pas zo dat de streepjescode ongeveer het witte kader vult. Is het beeld dan erg wazig, ga dan iets verder van de camera.</li>
          <li>Zorg voor genoeg licht en kantel de pas iets als hij glimt. Is het erg donker, dan maakt DRP het scherm wit om bij te lichten.</li>
          <li>Een kleine code lukt beter dichterbij. DRP zegt het als de code te klein in beeld is.</li>
          <li>Zijn er meer camera's, dan kies je onder het beeld een andere. DRP onthoudt je keuze.</li>
        </ul>
        <h3>De camera start niet</h3>
        <ul>
          <li>Sluit andere programma's die de camera gebruiken, zoals Teams of Zoom.</li>
          <li>Kijk in Windows bij <b>Instellingen</b>, <b>Privacy en beveiliging</b>, <b>Camera</b> of bureaublad-apps de camera mogen gebruiken.</li>
        </ul>
        <p>Het beeld wordt alleen gebruikt om de code te lezen. DRP bewaart of verstuurt het niet, en scannen werkt ook zonder internet.</p>
      </>
    )
  },
  participantRemove: {
    title: 'Deelnemer verwijderen',
    body: (
      <>
        <p>De deelnemer verdwijnt helemaal uit DRP, met alle licenties en verenigingen. Ook de inschrijvingen bij alle wedstrijden verdwijnen, ook bij wedstrijden die al geweest zijn.</p>
        <ul>
          <li>Huurtransponders komen weer vrij en blijven in de lijst staan.</li>
          <li>Andere transponders van deze deelnemer worden verwijderd.</li>
          <li>Staat de deelnemer in een bestand dat je later importeert, dan komt hij of zij terug, maar zonder de inschrijvingen.</li>
        </ul>
        <p className="tip"><b>Tip:</b> wil je iemand alleen uit één wedstrijd halen? Verwijder dan de inschrijving bij die wedstrijd.</p>
      </>
    )
  },
  participantChips: {
    title: 'Transponders van een deelnemer',
    body: (
      <>
        <p>Een transponder is het zendertje waarmee MyLaps de renner herkent. Hier zie je welke transponders bij deze deelnemer horen. Wijzigingen worden meteen bewaard en gelden voor alle wedstrijden.</p>
        <Terms items={[
          ['Vinkje', 'Aan betekent dat de transponder meegaat naar MyLaps en op de lijsten staat. Zet het uit als de renner deze transponder nu niet gebruikt.'],
          ['Toevoegen', 'Geeft de renner een huurtransponder, een eigen of andere transponder, of een dummy.'],
          ['Pijltje terug', 'Geeft een huurtransponder vrij, zodat een andere renner hem kan krijgen.'],
          ['Prullenbak', 'Haalt een eigen of andere transponder, of een dummy, bij deze renner weg.']
        ]} />
        <p>Een geïmporteerde transponder komt uit de deelnemerslijst. Die kun je niet verwijderen, wel uitzetten.</p>
        <h3>Meer dan drie transponders</h3>
        <p>In het MyLaps-bestand passen er drie per renner. DRP neemt eerst de geïmporteerde, daarna dummy, huur, overig en eigen. Staat de goede er niet bij, zet dan een andere uit.</p>
      </>
    )
  },
  chipAdd: {
    title: 'Transponder toevoegen',
    body: (
      <>
        <p>Kies eerst het type. Dat bepaalt of de transponder bij één of bij meer renners mag staan.</p>
        <Terms items={[
          ['Huur', 'Een transponder van de organisatie. Hij hoort bij één renner tegelijk en kan daarna weer worden vrijgegeven. Bij een deelnemer kies je een vrije code uit de lijst, of je typt een nieuwe.'],
          ['Eigen', 'De renner heeft de transponder zelf gekocht. Dit type kies je alleen bij een deelnemer.'],
          ['Overig', 'Een andere transponder. Die mag bij meer dan één renner staan.'],
          ['Dummy (geen transponder)', 'Voor een renner die zonder transponder rijdt. DRP stelt zelf de volgende vrije code voor. De bediener van MyLaps ziet dan dat er geen transponder is.']
        ]} />
        <h3>De code</h3>
        <ul>
          <li>Een transpondercode bestaat uit twee letters, een streepje en vijf cijfers, zoals FG-12345. De eerste letter is nooit een A.</li>
          <li>Een dummycode begint met GT, zoals GT-00001.</li>
          <li>Hoofdletters maakt DRP zelf.</li>
        </ul>
        <h3>De code wordt niet geaccepteerd</h3>
        <p>Controleer of je de code goed hebt overgenomen. Staat een huurtransponder nog bij een andere renner, geef hem dan eerst vrij bij <b>Transponders</b> in het menu.</p>
      </>
    )
  },
  licenses: {
    title: 'Licenties',
    body: (
      <>
        <p>Aan de barcode van een licentie herkent DRP de renner als je bij de inschrijving scant. Meestal komen de licenties vanzelf mee met de import.</p>
        <Terms items={[
          ['Licentie', 'De wedstrijdlicentie, met een nummer, een barcode en een omschrijving zoals Junioren.'],
          ['Basislicentie', 'De licentie van een basislid. Die heeft alleen een jaar en een barcode.'],
          ['Toevoegen', 'Voegt een licentie met de hand toe, bijvoorbeeld als de renner een nieuwe pas heeft.'],
          ['Potlood en prullenbak', 'Wijzigen of verwijderen de licentie. Verwijderen gebeurt meteen, zonder vraag vooraf.']
        ]} />
        <p>Oude licenties mogen blijven staan. In lijsten en exports gebruikt DRP de nieuwste. Heeft een renner geen wedstrijdlicentie, dan komt de barcode van de basislicentie in de export.</p>
      </>
    )
  },
  license: {
    title: 'Licentie invullen',
    body: (
      <>
        <Terms items={[
          ['Soort', 'Kies Licentie voor een wedstrijdlicentie en Basislicentie voor een basislid. Bij een basislicentie zijn een nummer en omschrijving niet nodig.'],
          ['Jaar', 'Het jaar waarvoor de licentie geldt. Een deelnemer heeft per jaar één licentie en één basislicentie. Bestaat die al voor dit jaar, dan wordt die vervangen.'],
          ['Licentienummer', 'Het nummer op de licentie, alleen cijfers.'],
          ['Barcode', 'Het nummer onder de streepjescode. Je kunt in dit vak klikken en de pas scannen. Let op: de meeste scanners geven daarna Enter, en dan slaat DRP de licentie op. Vul de barcode dus als laatste in.'],
          ['Omschrijving', 'De soort licentie, zoals Junioren. Bij de indeling MyLaps criterium komt deze in de kolom Class.']
        ]} />
        <p>Staat dezelfde licentie al bij iemand anders, dan meldt DRP dat en wordt er niets opgeslagen.</p>
      </>
    )
  },
  clubs: {
    title: 'Verenigingen',
    body: (
      <>
        <p>Hier staat van welke verenigingen de renner lid is. Dat kunnen er meer zijn.</p>
        <ul>
          <li>Kies een vereniging uit de lijst of typ een nieuwe naam, en klik op <b>Toevoegen</b>.</li>
          <li>Een vereniging die je zelf hebt toegevoegd, haal je weg met de prullenbak. Dat geldt alleen voor deze renner.</li>
          <li>Een vereniging zonder prullenbak komt uit de deelnemerslijst. Die wordt bij de volgende import bijgewerkt.</li>
        </ul>
        <p>In het MyLaps-bestand en in de algemene lijst past één vereniging. DRP neemt een vereniging uit de import vóór een vereniging die je zelf hebt toegevoegd. Zijn er meer, dan telt de eerste op alfabet.</p>
      </>
    )
  },
  chips: {
    title: 'Transponders',
    body: (
      <>
        <p>Hier staan de huurtransponders, dummy's en andere transponders die in DRP zijn toegevoegd. Transponders uit de deelnemerslijst staan hier niet; die zie je bij de deelnemer zelf.</p>
        <Terms items={[
          ['Nieuwe transponder', 'Zet een transponder in de lijst. Doe dit één keer voor alle huurtransponders, dan kun je ze bij het inschrijven uit een lijst kiezen.'],
          ['Alle huur vrijgeven', 'Maakt alle huurtransponders in één keer los van de renners.'],
          ["Dummy's verwijderen", 'Haalt alle dummycodes weg, ook bij de renners.'],
          ['Pijltje terug', 'Geeft één huurtransponder vrij.'],
          ['Prullenbak', 'Verwijdert de transponder uit DRP. Doe dit bijvoorbeeld als hij kwijt of kapot is.']
        ]} />
        <h3>Zoeken</h3>
        <p>Typ een deel van de code of van de naam. Met de keuzelijst ernaast laat je één type zien. Zo vind je snel wie een bepaalde huurtransponder heeft.</p>
        <h3>De kolom Deelnemer</h3>
        <p>Bij een huurtransponder betekent <b>Vrij</b> dat je hem kunt uitdelen. Bij andere typen betekent <b>Niet gekoppeld</b> dat er geen renner bij hoort.</p>
        <p className="tip"><b>Let op:</b> DRP onthoudt wie welke huurtransponder heeft, ook na de wedstrijd. Geef ze dus vóór elke nieuwe wedstrijd vrij.</p>
      </>
    )
  },
  chipsRelease: {
    title: 'Alle huurtransponders vrijgeven',
    body: (
      <>
        <p>Alle huurtransponders worden losgemaakt van hun renner. Ze blijven in de lijst staan, zijn weer ingeschakeld en je kunt ze opnieuw uitdelen.</p>
        <p>De inschrijvingen blijven bestaan, maar bij de renners staat de huurtransponder er niet meer bij. Exporteer je een oude wedstrijd daarna opnieuw, dan ontbreken die codes dus.</p>
        <h3>Het goede moment</h3>
        <ol>
          <li>Exporteer de vorige wedstrijd, als je dat nog niet hebt gedaan.</li>
          <li>Controleer of alle huurtransponders zijn ingeleverd.</li>
          <li>Geef ze vrij, voordat je voor de nieuwe wedstrijd gaat inschrijven.</li>
        </ol>
      </>
    )
  },
  chipsDummies: {
    title: "Alle dummy's verwijderen",
    body: (
      <>
        <p>Een dummy is een code voor een renner die zonder transponder rijdt. Na de wedstrijd heb je die codes meestal niet meer nodig.</p>
        <p>Alle dummycodes verdwijnen, ook bij de renners die er een hebben. Daarna begint DRP weer bij GT-00001. De renners en hun inschrijvingen blijven bestaan.</p>
        <p className="tip"><b>Let op:</b> exporteer eerst de wedstrijd als het MyLaps-bestand nog niet gemaakt is.</p>
      </>
    )
  },
  chipRemove: {
    title: 'Transponder verwijderen',
    body: (
      <>
        <p>De transponder verdwijnt uit de lijst en bij de renner die ernaast staat. Staat dezelfde code ook bij een andere renner, dan blijft hij daar staan.</p>
        <p className="tip"><b>Tip:</b> wil je een huurtransponder alleen terugnemen? Klik dan op Annuleren en gebruik het pijltje terug. De transponder blijft dan in de lijst en is weer vrij.</p>
      </>
    )
  },
  subscriptions: {
    title: 'Inschrijvingen',
    body: (
      <>
        <p>Hier schrijf je deelnemers in voor deze wedstrijd. Rechts zoek of scan je een renner, links zie je wie er al is ingeschreven.</p>
        <h3>De lijst</h3>
        <Terms items={[
          ['Tabbladen', 'Elke categorie met inschrijvingen heeft een tabblad. Het getal is het aantal inschrijvingen.'],
          ['Barcode', 'De barcode van de nieuwste licentie, of anders die van de basislicentie.'],
          ['Transponders', 'De ingeschakelde transponders van de renner. Is dit leeg, dan krijgt MyLaps geen transponder door.'],
          ['Potlood', 'Opent de inschrijving rechts, om de categorie, het rugnummer of de transponders te wijzigen.'],
          ['Vinkjes', 'Selecteren inschrijvingen om te verwijderen of apart te exporteren. Een selectie blijft staan als je naar een ander tabblad gaat.']
        ]} />
        <h3>Exporteren</h3>
        <p>Met <b>Exporteren</b> maak je het bestand voor MyLaps of een lijst om af te drukken. Wil je maar één categorie, klik dan eerst op het tabblad van die categorie.</p>
        <h3>Nakomers</h3>
        <ol>
          <li>Schrijf de renner gewoon in.</li>
          <li>Zet een vinkje voor de naam.</li>
          <li>Klik op <b>Exporteren</b>. Bij Inschrijvingen staat dan <b>Selectie</b>.</li>
          <li>Vul een toevoeging in, bijvoorbeeld Extra B-01, zodat de bediener van MyLaps ziet dat het een extra lijst is.</li>
        </ol>
      </>
    )
  },
  enrol: {
    title: 'Deelnemer inschrijven',
    body: (
      <>
        <h3>Met een barcodescanner</h3>
        <ol>
          <li>Scan de licentie. De cursor staat al in het zoekvak.</li>
          <li>Controleer de naam, de categorie en het rugnummer.</li>
          <li>Druk op Enter. Je kunt meteen de volgende renner scannen.</li>
        </ol>
        <h3>Met de camera</h3>
        <p>Klik op <b>Scannen met camera</b> en houd de licentie voor de camera. Daarna gaat het net zo als met een barcodescanner.</p>
        <h3>Zonder scanner</h3>
        <p>Typ een naam, woonplaats, nummer of transponder en klik op de goede renner. Is er maar één gevonden, dan kun je ook op Enter drukken. De lijst toont hooguit 20 renners. Staat de goede er niet bij, typ dan iets meer.</p>
        <h3>De velden</h3>
        <Terms items={[
          ['Categorie', 'DRP houdt de laatste categorie vast voor de volgende renner.'],
          ['Rugnummer', 'DRP stelt het nummer voor dat volgt op het hoogste in deze categorie. Is de categorie nog leeg, dan telt DRP verder vanaf het hoogste nummer van de hele wedstrijd. Je mag altijd een ander nummer invullen, zolang het in deze categorie vrij is.'],
          ['Transponders', 'Controleer of de goede transponder aanstaat. Met Toevoegen geef je de renner er een.'],
          ['Potlood', 'Opent de gegevens van de renner, bijvoorbeeld om een nieuwe licentie toe te voegen. Daarna kom je hier terug.'],
          ['Kruisje', 'Verkeerde renner? Hiermee zoek je opnieuw.']
        ]} />
        <h3>De renner is niet te vinden</h3>
        <p>Klik op <b>Nieuwe deelnemer maken</b>. Had je een pas gescand, dan staat die code al ingevuld. Vul de rest in en klik op Opslaan. Ga daarna links bovenaan terug naar de wedstrijd. De renner staat dan klaar om in te schrijven.</p>
        <h3>DRP weigert de inschrijving</h3>
        <p>De renner staat dan al in deze categorie, of het rugnummer is al bezet. In een ándere categorie van dezelfde wedstrijd mag een renner wel ook starten.</p>
      </>
    )
  },
  subscriptionsRemove: {
    title: 'Inschrijvingen verwijderen',
    body: (
      <>
        <p>De aangevinkte renners worden uit deze wedstrijd gehaald. Vinkjes op andere tabbladen tellen ook mee, dus controleer het aantal in de titel van het venster.</p>
        <p>De deelnemers zelf en hun transponders blijven in DRP. Had een renner een huurtransponder, geef die dan apart vrij bij <b>Transponders</b>.</p>
        <p>De rugnummers van de andere renners veranderen niet.</p>
      </>
    )
  },
  export: {
    title: 'Inschrijvingen exporteren',
    body: (
      <>
        <p>Je maakt hier een bestand van de inschrijvingen. Na een klik op <b>Exporteren</b> kies je waar het wordt opgeslagen.</p>
        <Terms items={[
          ['Inschrijvingen', 'Alle categorieën, alleen de categorie van het geopende tabblad, of alleen de renners die je hebt aangevinkt.'],
          ['Indeling', 'Welke gegevens in het bestand komen. Zie hieronder.'],
          ['Bestandsformaat', 'CSV voor MyLaps, Excel om de lijst nog aan te passen, PDF om af te drukken.'],
          ['Kolommen kiezen', 'Hiermee laat je kolommen weg. Voor MyLaps laat je alles aanstaan.'],
          ['Toevoeging aan bestandsnaam', 'Een extra stukje achter de naam, zoals Extra B-01. Handig voor nakomers.']
        ]} />
        <h3>De indelingen</h3>
        <Terms items={[
          ['MyLaps veldrit', 'In de kolom Class staat de alias van de categorie.'],
          ['MyLaps criterium', 'In de kolom Class staat de omschrijving van de licentie, zoals Junioren.'],
          ['Eenvoudige printlijst', 'Rugnummer, naam, woonplaats en transponders, per categorie onder elkaar. Het formaat springt dan op PDF.'],
          ['Algemene lijst', 'Een lijst met Nederlandse kolomnamen, waarvan jij de kolommen kiest.']
        ]} />
        <h3>De bestandsnaam</h3>
        <p>DRP maakt de naam van de wedstrijd, de datum, de gekozen categorie en je toevoeging. Bij een selectie staat de categorie er niet in. Zet die dan zelf in de toevoeging.</p>
        <p>Na het opslaan verschijnt de knop <b>Tonen in map</b>. Lukt opslaan niet, dan staat het oude bestand waarschijnlijk nog open in een ander programma.</p>
      </>
    )
  },
  sponsors: {
    title: 'Sponsoren',
    body: (
      <>
        <p>Hier staan alle sponsoren, met hun bedrag en contactpersoon. Je voert een sponsor één keer in en gebruikt hem bij elke wedstrijd opnieuw.</p>
        <Terms items={[
          ['Nieuwe sponsor', 'Voegt een sponsor toe.'],
          ['Zoeken', 'Zoekt op bedrijfsnaam, locatie en contactpersoon.'],
          ['Bedrijfsnaam of potlood', 'Opent de gegevens om ze te bekijken of te wijzigen.'],
          ['Vinkjes en Verwijderen', 'Vink een of meer sponsoren aan om ze te verwijderen. Alleen aangevinkte sponsoren die je op dat moment ziet, tellen mee.'],
          ['Bedrag', 'Bepaalt de volgorde op de premielijst: het hoogste bedrag staat bovenaan.']
        ]} />
        <h3>Premies verdelen</h3>
        <p>Een sponsor telt pas mee bij een wedstrijd als je hem daar toevoegt. Ga naar <b>Wedstrijden</b> en klik bij de wedstrijd op <b>Premies</b>.</p>
      </>
    )
  },
  sponsor: {
    title: 'Sponsor invullen',
    body: (
      <>
        <p>Alleen de bedrijfsnaam is verplicht.</p>
        <Terms items={[
          ['Bedrijfsnaam', 'Komt op de premielijst. Wil je de naam daar over twee regels verdelen, typ dan \\n op de plaats waar de nieuwe regel begint.'],
          ['Locatie', 'De plaats van het bedrijf. Die is voor je eigen overzicht en staat niet op de premielijst.'],
          ['Bedrag in euro', 'Bijvoorbeeld 75 of 1.250,50. Het bedrag bepaalt de volgorde op de premielijst, maar staat er zelf niet op. Laat je het leeg, dan wordt het 0.'],
          ['Slogan', 'De tekst die op de premielijst naast de naam staat, bijvoorbeeld voor de speaker. Druk op Enter voor een nieuwe regel.'],
          ['Contactpersoon', 'Naam, adres en telefoon zijn voor je eigen administratie. Ze komen niet op de premielijst.']
        ]} />
        <p>Een wijziging geldt voor alle wedstrijden waar deze sponsor bij staat. Maak een premielijst die je al had opgeslagen dan opnieuw.</p>
      </>
    )
  },
  sponsorsRemove: {
    title: 'Sponsoren verwijderen',
    body: (
      <>
        <p>De gekozen sponsoren verdwijnen helemaal uit DRP, ook uit de premies van alle wedstrijden. De verdeling over de series gaat daarbij verloren.</p>
        <p className="tip"><b>Tip:</b> doet een sponsor alleen bij één wedstrijd niet mee? Klik dan op Annuleren en haal de sponsor daar weg bij <b>Premies</b>. De gegevens blijven dan bewaard voor een volgende keer.</p>
      </>
    )
  },
  contributions: {
    title: 'Premies',
    body: (
      <>
        <p>Hier verdeel je de sponsoren over de premieseries van deze wedstrijd. Dat doe je per categorie.</p>
        <ol>
          <li>Klik op het tabblad van de categorie.</li>
          <li>Klik op <b>Sponsor toevoegen</b>. Je kunt ook alle sponsoren in één keer toevoegen.</li>
          <li>Typ achter elke sponsor de nummers van de series waarin hij voorkomt, bijvoorbeeld 1, 2, 5.</li>
          <li>Druk op Enter of klik ergens anders. De series zijn dan opgeslagen.</li>
          <li>Klik op <b>Premielijst maken</b> voor een PDF om af te drukken.</li>
        </ol>
        <h3>Goed om te weten</h3>
        <ul>
          <li>Tussen de nummers mag een komma, puntkomma of spatie staan. DRP zet ze zelf op volgorde.</li>
          <li>Onder de lijst zie je hoeveel sponsoren er in elke serie zitten.</li>
          <li>Is een serie vol, dan staat dat onder het vak. Die invoer is nog niet opgeslagen. Haal de volle serie weg en druk weer op Enter.</li>
          <li>Het maximum per serie wijzig je bij <b>Wedstrijden</b>, met het potlood.</li>
          <li>Een sponsor zonder series komt niet op de premielijst.</li>
          <li>Met de vinkjes haal je sponsoren uit deze wedstrijd, of maak je een premielijst van alleen de selectie.</li>
        </ul>
      </>
    )
  },
  contributionAdd: {
    title: 'Sponsor aan de premies toevoegen',
    body: (
      <>
        <Terms items={[
          ['Sponsor', 'Kies één sponsor, of laat Alle sponsoren staan om iedereen in één keer toe te voegen.'],
          ['Categorie', 'Alleen de categorie van het geopende tabblad, of meteen alle categorieën.'],
          ['Nieuwe sponsor maken', 'Staat de sponsor nog niet in DRP, dan maak je hem hier aan. Hij komt meteen in de geopende categorie.']
        ]} />
        <p>Sponsoren die er al bij stonden, houden hun series. Je kunt dus gerust nog een keer alle sponsoren toevoegen als er later een bij komt.</p>
        <p>Na het toevoegen vul je achter elke sponsor nog de series in.</p>
      </>
    )
  },
  contributionsRemove: {
    title: 'Sponsoren uit de premies halen',
    body: (
      <>
        <p>De aangevinkte sponsoren worden bij deze wedstrijd weggehaald, met de series die je erachter had ingevuld. Bij andere wedstrijden verandert er niets en de sponsoren zelf blijven bestaan.</p>
        <p>Vinkjes op andere tabbladen tellen ook mee. Controleer dus het aantal in de titel van het venster.</p>
      </>
    )
  },
  premiums: {
    title: 'Premielijst maken',
    body: (
      <>
        <p>De premielijst is een PDF voor bijvoorbeeld de speaker. Elke serie van elke categorie krijgt een eigen pagina.</p>
        <Terms items={[
          ['Sponsoren', 'Alle categorieën, alleen de categorie van het geopende tabblad, of alleen de sponsoren die je hebt aangevinkt.'],
          ['Series', 'Haal het vinkje weg bij series die je niet wilt afdrukken.']
        ]} />
        <h3>Wat staat erop?</h3>
        <ul>
          <li>De categorie en het nummer van de serie.</li>
          <li>Per sponsor de bedrijfsnaam en de slogan.</li>
          <li>De sponsor met het hoogste bedrag staat bovenaan. Het bedrag zelf staat er niet op.</li>
        </ul>
        <p>Na een klik op <b>Opslaan als PDF</b> kies je waar het bestand komt. Met <b>Tonen in map</b> vind je het terug. Verander je daarna iets aan de premies, maak de lijst dan opnieuw.</p>
      </>
    )
  },
  about: {
    title: 'Over DRP',
    body: (
      <>
        <p>Hier werk je DRP bij, maak je een back-up en zie je welke versie je gebruikt.</p>
        <Terms items={[
          ['Updates', 'Controleren of er een nieuwe versie is, en die installeren.'],
          ['Back-up', 'Alle gegevens bewaren in één bestand, of terugzetten.'],
          ['Gegevens op deze pc', 'De map waarin DRP alles bewaart.'],
          ['Versie en databaseversie', 'Geef deze nummers door als je een probleem meldt. Dan is meteen duidelijk om welke versie het gaat.']
        ]} />
        <p>Bij de eerste drie onderdelen staat een eigen vraagteken met meer uitleg.</p>
      </>
    )
  },
  updates: {
    title: 'Updates',
    body: (
      <>
        <p>Dit is het enige waarvoor DRP internet gebruikt. DRP kijkt kort na het starten zelf of er een nieuwe versie is. Is die er, dan staat er <b>update</b> achter Over DRP in het menu.</p>
        <ol>
          <li>Klik op <b>Downloaden</b>. Je kunt intussen doorwerken.</li>
          <li>Klik daarna op <b>Installeren en herstarten</b>. DRP sluit even af en start vanzelf weer.</li>
        </ol>
        <ul>
          <li>Er wordt niets geïnstalleerd zonder dat jij erop klikt.</li>
          <li>Je gegevens blijven staan. Een back-up vooraf is wel verstandig.</li>
          <li>Ubuntu vraagt bij het installeren om je wachtwoord.</li>
          <li>Geen internet? Dan kun je DRP gewoon blijven gebruiken.</li>
        </ul>
        <p className="tip"><b>Tip:</b> installeer een update liever niet vlak voor of tijdens een wedstrijd.</p>
      </>
    )
  },
  backup: {
    title: 'Back-up',
    body: (
      <>
        <p>Je gegevens staan alleen op deze pc. Gaat de pc stuk, dan ben je zonder back-up alles kwijt. Maak er dus regelmatig een, in elk geval na elke wedstrijd.</p>
        <h3>Back-up maken</h3>
        <ol>
          <li>Klik op <b>Back-up maken</b>.</li>
          <li>Kies een plaats buiten deze pc, zoals een usb-stick.</li>
        </ol>
        <p>In het bestand staat alles: wedstrijden, categorieën, deelnemers, transponders, inschrijvingen, sponsoren en premies. De datum staat in de naam.</p>
        <p>Het bestand is versleuteld. Op deze pc opent DRP het vanzelf; je hoeft dus niets te onthouden. Op een andere pc heb je de <b>herstelsleutel</b> nodig. Bewaar die daarom apart.</p>
        <h3>Terugzetten</h3>
        <p>Klik op <b>Terugzetten</b> en kies het bestand. DRP laat eerst zien wat erin staat en vraagt of je het zeker weet. Een back-up vervangt alle gegevens; samenvoegen kan niet.</p>
        <h3>Naar een andere pc</h3>
        <p>Maak op de ene pc een back-up en zet die op de andere terug. DRP vraagt daar om de herstelsleutel van de eerste pc. Werk DRP daar eerst bij, want een back-up uit een nieuwere versie werkt niet altijd in een oudere.</p>
        <h3>Oude back-ups</h3>
        <p>Back-ups van vóór versie 3.0.0-alpha.9 zijn niet versleuteld. Je kunt ze nog gewoon terugzetten, maar iedereen kan ze lezen. Maak een nieuwe back-up en verwijder de oude.</p>
        <p className="tip"><b>Let op:</b> bestanden die je exporteert, zoals een lijst in Excel of PDF, zijn niet versleuteld.</p>
      </>
    )
  },
  backupRestore: {
    title: 'Back-up terugzetten',
    body: (
      <>
        <p>Controleer eerst de datum en de aantallen in het venster. Is dit de back-up die je bedoelt?</p>
        <p>Klik je op <b>Terugzetten</b>, dan worden alle gegevens in DRP vervangen door die uit de back-up. Alles wat je na het maken van de back-up hebt ingevoerd, staat er dan niet meer in.</p>
        <h3>Toch de verkeerde gekozen?</h3>
        <p>DRP bewaart eerst een kopie van je huidige gegevens. Zo haal je die terug:</p>
        <ol>
          <li>Klik bij Back-up nog een keer op <b>Terugzetten</b>.</li>
          <li>Ga naar de map <b>back-ups</b> in de gegevensmap van DRP. Waar die staat, zie je bij <b>Gegevens op deze pc</b>.</li>
          <li>Kies het nieuwste bestand dat begint met <i>voor herstel</i>.</li>
        </ol>
      </>
    )
  },
  recoveryKey: {
    title: 'Herstelsleutel',
    body: (
      <>
        <p>DRP versleutelt je gegevens en je back-ups. Elke pc maakt daarvoor zelf een eigen sleutel. Op deze pc gebruikt DRP die vanzelf.</p>
        <p>De herstelsleutel is diezelfde sleutel, om te bewaren. Je hebt hem nodig als je:</p>
        <ul>
          <li>een back-up op een andere pc terugzet;</li>
          <li>een back-up terugzet nadat deze pc stuk is gegaan of opnieuw is geïnstalleerd;</li>
          <li>de melding krijgt dat DRP vergrendeld is.</li>
        </ul>
        <h3>Bewaren</h3>
        <ol>
          <li>Klik op <b>Sleutel tonen</b>.</li>
          <li>Klik op <b>Opslaan als PDF</b> en druk het vel af. Of schrijf de sleutel over en klik op <b>Ik heb de sleutel opgeschreven</b>.</li>
          <li>Leg het vel op een andere plaats dan je back-ups.</li>
        </ol>
        <p>De vier tekens achter het woord sleutel zijn de naam. Daaraan zie je welke sleutel bij welke back-up hoort. De naam zelf is niet geheim.</p>
        <p className="tip"><b>Let op:</b> wie een back-up én de herstelsleutel heeft, kan alle persoonsgegevens lezen. Is de sleutel kwijt en de pc stuk, dan kan niemand de back-ups nog openen.</p>
      </>
    )
  },
  backupKey: {
    title: 'Back-up van een andere pc',
    body: (
      <>
        <p>Deze back-up is gemaakt met de sleutel van een andere pc, of van deze pc voordat DRP opnieuw werd geïnstalleerd. Vul de herstelsleutel in die daarbij hoort.</p>
        <h3>Waar vind je die?</h3>
        <ul>
          <li>Op het vel dat je hebt afgedrukt of opgeslagen. De naam van de sleutel staat bovenaan.</li>
          <li>Doet de andere pc het nog? Open daar DRP en klik bij <b>Over DRP</b> op <b>Sleutel tonen</b>.</li>
        </ul>
        <p>Na het terugzetten gebruikt deze pc weer zijn eigen sleutel. De herstelsleutel van de andere pc hoef je hier dus maar één keer in te vullen.</p>
      </>
    )
  },
  locked: {
    title: 'DRP is vergrendeld',
    body: (
      <>
        <p>Je gegevens zijn versleuteld. De sleutel staat in de beveiligde opslag van Windows of Ubuntu, en die geeft hem nu niet. Dat kan gebeuren als het wachtwoord van de pc door iemand anders is hersteld, of als de gegevensmap van een andere pc komt.</p>
        <Terms items={[
          ['Ontgrendelen', 'Vul de herstelsleutel in die je hebt bewaard. DRP opent dan met al je gegevens en onthoudt de sleutel weer.'],
          ['Opnieuw proberen', 'Vraagt de sleutel nog een keer op. Vraagt Ubuntu om het wachtwoord van de sleutelhanger, vul dat dan in.'],
          ['Leeg beginnen', 'Alleen als je de herstelsleutel echt niet meer hebt. DRP start dan zonder gegevens.']
        ]} />
        <p>Zolang DRP vergrendeld is, verandert er niets aan je gegevens.</p>
      </>
    )
  },
  startEmpty: {
    title: 'Leeg beginnen',
    body: (
      <>
        <p>DRP maakt een nieuwe sleutel en begint zonder wedstrijden, deelnemers en sponsoren.</p>
        <p>De vergrendelde gegevens worden niet verwijderd. Ze staan in de gegevensmap in een bestand dat begint met <i>vergrendeld</i>.</p>
        <p className="tip"><b>Tip:</b> heb je nog een back-up van vóór versie 3.0.0-alpha.9? Die is niet versleuteld en kun je daarna gewoon terugzetten bij <b>Over DRP</b>.</p>
      </>
    )
  },
  dataFolder: {
    title: 'Gegevens op deze pc',
    body: (
      <>
        <p>In deze map bewaart DRP alle gegevens. Elke wijziging wordt meteen opgeslagen, dus je hoeft bij het afsluiten niets te bewaren.</p>
        <Terms items={[
          ['drp.sqlite', 'De database met al je gegevens, versleuteld. Bestanden met dezelfde naam en een toevoeging horen erbij.'],
          ['sleutel.json', 'De sleutel, beveiligd door Windows of Ubuntu. Zonder dit bestand heb je de herstelsleutel nodig.'],
          ['Map back-ups', 'De kopieën die DRP maakt voordat je een back-up terugzet, ook versleuteld. Deze map bestaat pas na de eerste keer.']
        ]} />
        <h3>De sleutel staat nog in een bestand</h3>
        <p>Bij de eerste start is dat normaal. DRP controleert bij de volgende start of de beveiligde opslag van de pc werkt en haalt de leesbare sleutel daarna weg. Blijft de melding staan, dan heeft deze pc geen beveiligde opslag, bijvoorbeeld Ubuntu zonder sleutelhanger. Wie bij je bestanden kan, kan de gegevens dan ook lezen. Je back-ups zijn wel beschermd.</p>
        <p className="tip"><b>Let op:</b> wijzig, verplaats of verwijder hier zelf niets, zeker niet als DRP openstaat. Wil je de gegevens bewaren of meenemen, gebruik dan <b>Back-up maken</b>.</p>
      </>
    )
  }
} satisfies Record<string, Topic>

export type HelpTopic = keyof typeof topics

/** Een vraagteken dat de uitleg over een onderdeel in een eigen venster toont. */
export function HelpButton({ topic }: { topic: HelpTopic }) {
  const [open, setOpen] = useState(false)
  const { title } = topics[topic]
  return (
    <>
      {/* De muisklik haalt de cursor niet weg, zodat je na het sluiten verder kunt typen of scannen. */}
      <button type="button" className="icon help" title="Uitleg" aria-label="Uitleg" aria-description={title} aria-haspopup="dialog"
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(true)}><CircleHelp /></button>
      {/* Buiten het formulier geplaatst: een vraagteken kan ook in een invulvenster staan. */}
      {open && createPortal(<HelpDialog topic={topic} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}

function HelpDialog({ topic, onClose }: { topic: HelpTopic; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { title, body } = topics[topic]
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="wide help-dialog" aria-labelledby={id} onClose={onClose}
      onCancel={(e) => e.stopPropagation() /* React geeft Esc anders door aan het invulvenster eronder. */}>
      <h2 id={id}>{title}</h2>
      <div className="help-text" tabIndex={0}>{body}</div>
      <footer><button type="button" className="primary" onClick={() => ref.current?.close()}>Sluiten</button></footer>
    </dialog>
  )
}
