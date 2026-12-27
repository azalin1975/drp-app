// Maakt de schermafbeeldingen voor de handleiding, met verzonnen gegevens.
// Gebruik na npm run build: xvfb-run -a node test/handleiding.mjs
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const shots = join(import.meta.dirname, '../docs/handleiding/schermen')
const work = mkdtempSync(join(tmpdir(), 'drp-handleiding-'))
mkdirSync(shots, { recursive: true })
const app = await _electron.launch({
  args: ['.', '--no-sandbox', '--disable-gpu', '--force-device-scale-factor=2', '--lang=nl'],
  env: { ...process.env, DRP_DATA: join(work, 'DRP'), LANGUAGE: 'nl', LC_ALL: 'nl_NL.UTF-8' }
})
const page = await app.firstWindow()
page.setDefaultTimeout(5000)
await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' })
const height = (h) => app.evaluate(({ BrowserWindow }, h) => BrowserWindow.getAllWindows()[0].setContentSize(1080, h), h)
await height(620)
// Met de herstelsleutel al bewaard, zodat het menu er gewoon uitziet.
await page.evaluate(() => window.drp.call('key.markSaved'))
await page.reload()

const button = (name, options) => page.getByRole('button', { name, ...options })
const dialog = page.getByRole('dialog')
const closed = () => dialog.waitFor({ state: 'detached' })
/** Schermafbeelding van het hele venster of van één onderdeel, met rode kaders om wat de tekst aanwijst. */
async function shot(name, { part, mark = [] } = {}) {
  await page.mouse.move(0, 0)
  for (const m of mark) await m.evaluate((e) => { e.style.outline = '3px solid #d8001b'; e.style.outlineOffset = '3px' })
  await page.waitForTimeout(250)
  await (part ?? page).screenshot({ path: join(shots, `${name}.png`) })
  for (const m of mark) await m.evaluate((e) => { e.style.outline = e.style.outlineOffset = '' })
}
const menu = (name) => page.getByRole('navigation').getByRole('button', { name })

// Wedstrijden
await menu('Wedstrijden').click()
await page.getByText('Nog geen wedstrijden').waitFor()
for (const [name, date, limit] of [['Veldrit van het Voorbeeld', '2027-01-10', '0'], ['Voorjaarscriterium', '2027-04-18', '3'], ['Avondronde Proefdorp', '2027-06-03', '0']]) {
  await button('Nieuwe wedstrijd').click()
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill(name)
  await page.getByLabel('Datum').fill(date)
  await page.getByLabel('Maximum aantal sponsoren').fill(limit)
  if (limit === '3') await shot('wedstrijd-maken', { part: dialog })
  await button('Opslaan').click()
  await closed()
}

// Categorieën
await menu('Categorieën').click()
for (const [name, alias] of [['Nieuwelingen', 'nwl'], ['Junioren', 'jun'], ['Elite / Beloften', 'elite']]) {
  await button('Nieuwe categorie').click()
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill(name)
  await page.getByRole('textbox', { name: 'Alias' }).fill(alias)
  await button('Opslaan').click()
  await closed()
}
await shot('categorieen', { mark: [menu('Categorieën'), button('Nieuwe categorie')] })

// Deelnemers importeren
const people = ['Sanne;van der;Voorbeeld', 'Daan;;Testman', 'Emma;de;Proef', 'Lucas;;Fictief', 'José;;Specimen', 'Noor;van;Verzonnen', 'Bram;;Monster', 'Lotte;;Bedacht', 'Thijs;van den;Proefrit', 'Fleur;;Testrijder', 'Ruben;;Voorbeeldsma', 'Iris;de;Nep']
const columns = 'bondslidnummer;voornaam;tussenvoegsel;achternaam;woonplaats;licentienummer;licentiejaar;UCICode;licentie_barcode;district;afdeling;licentieomschrijving;verenigingen;sponsoren;chips;basis_barcode'
const rows = people.map((p, i) => [1001 + i, p, 'PROEFDORP', 501 + i, 2027, `NED200001${10 + i}`, 2027000000501 + i, 'Zuid', 'Midden', 'Junioren', 'WV Proef', '', i % 4 === 1 ? '' : `FG-${10001 + i}`, 2027000001001 + i].join(';'))
const csv = join(work, 'chip+leden.csv')
writeFileSync(csv, [columns, ...rows].join('\n'))
await app.evaluate(({ dialog }, path) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] }) }, csv)
await menu('Deelnemers').click()
await button('Importeren').click()
await dialog.getByText('bevat 12 deelnemers').waitFor()
await shot('importeren', { part: dialog })
await dialog.getByRole('button', { name: 'Importeren' }).click()
await page.getByText('12 toegevoegd').waitFor()
await closed()
await shot('deelnemers', { mark: [menu('Deelnemers'), button('Importeren'), button('Nieuwe deelnemer'), page.getByText('Laatste import')] })
await button('Sanne van der Voorbeeld').click()
await page.getByText('FG-10001').waitFor()
await shot('deelnemer')

// Transponders
await menu('Transponders').click()
for (const n of [1, 2, 3, 4]) {
  await button('Nieuwe transponder').click()
  await page.getByLabel('Code').fill(`HV-0000${n}`)
  await button('Toevoegen', { exact: true }).click()
  await closed()
}

// Inschrijven
await menu('Wedstrijden').click()
await button('Inschrijvingen van Voorjaarscriterium').click()
const side = page.getByRole('complementary')
const find = page.getByRole('searchbox', { name: 'Deelnemer zoeken' })
async function enrol(code, number, before) {
  await find.fill(code)
  await find.press('Enter')
  await page.getByLabel('Rugnummer').waitFor()
  await before?.()
  await button('Inschrijven', { exact: true }).click()
  await page.getByText(`met rugnummer ${number}.`).waitFor()
}
await enrol('2027000000501', 1, () => page.getByRole('combobox', { name: 'Categorie' }).selectOption({ label: 'Junioren' }))
await enrol('2027000000503', 2)
await enrol('2027000000504', 3)
await enrol('2027000000502', 4, async () => {
  await side.getByText('Geen transponders').waitFor()
  await height(700)
  await shot('inschrijven', { mark: [page.getByLabel('Rugnummer'), side.getByRole('button', { name: 'Toevoegen' }), button('Inschrijven', { exact: true })] })
  await height(620)
  await side.getByRole('button', { name: 'Toevoegen' }).click()
  await dialog.getByLabel('Code').fill('HV-00001')
  await shot('transponder-toevoegen', { part: dialog })
  await dialog.getByRole('button', { name: 'Toevoegen' }).click()
  await closed()
  await side.getByText('HV-00001').waitFor()
})
await enrol('2027000000506', 5, async () => {
  await side.getByRole('button', { name: 'Toevoegen' }).click()
  await dialog.getByLabel('Type').selectOption({ label: 'Dummy (geen transponder)' })
  await page.waitForFunction(() => document.querySelector('dialog input').value === 'GT-00001')
  await dialog.getByRole('button', { name: 'Toevoegen' }).click()
  await closed()
})
await button('Exporteren').click()
await shot('exporteren', { part: dialog })
await button('Annuleren').click()
await page.getByLabel('Noor van Verzonnen selecteren').check()
await shot('nakomer', { mark: [page.getByLabel('Noor van Verzonnen selecteren'), button('Exporteren')] })
await menu('Wedstrijden').click()
await page.getByText('5 inschrijvingen').waitFor()
await shot('wedstrijden', { mark: [button('Nieuwe wedstrijd'), page.locator('.actions').first()] })

await menu('Transponders').click()
await page.getByText('GT-00001').waitFor()
await shot('transponders', { mark: [menu('Transponders'), button('Alle huur vrijgeven'), button("Dummy's verwijderen")] })

// Sponsoren en premies
await menu('Sponsoren').click()
for (const [name, location, amount, slogan] of [['Bakkerij Voorbeeld', 'Proefdorp', '75', 'Elke dag vers'], ['Fietsen Fictief', 'Testdam', '250', 'Verkoop en reparatie\nOok op zaterdag'], ['Café De Proef', 'Proefdorp', '125', 'Na de koers naar De Proef']]) {
  await button('Nieuwe sponsor').click()
  await page.getByLabel('Bedrijfsnaam').fill(name)
  await page.getByLabel('Locatie').fill(location)
  await page.getByLabel('Bedrag in euro').fill(amount)
  await page.getByLabel('Slogan').fill(slogan)
  await button('Opslaan').click()
  await closed()
}
await shot('sponsoren', { mark: [menu('Sponsoren'), button('Nieuwe sponsor')] })
await menu('Wedstrijden').click()
await button('Premies van Voorjaarscriterium').click()
await page.getByRole('tab', { name: 'Junioren' }).click()
await button('Sponsor toevoegen').click()
await dialog.getByRole('button', { name: 'Toevoegen', exact: true }).click()
await closed()
for (const [name, series] of [['Bakkerij Voorbeeld', '1, 2'], ['Café De Proef', '1'], ['Fietsen Fictief', '1, 2, 3']]) {
  await page.getByLabel(`Series van ${name}`).fill(series)
  await page.getByLabel(`Series van ${name}`).press('Enter')
  await page.waitForTimeout(150)
}
await page.getByText('Serie 1: 3 van 3').waitFor()
await shot('premies', { mark: [button('Sponsor toevoegen'), button('Premielijst maken')] })

// Startscherm, als alles is ingevuld
await menu('Start').click()
await page.getByText('Direct naar').waitFor()
await height(690)
await shot('start', { mark: [menu('Start'), button('Inschrijvingen')] })
await height(620)

await menu('Over DRP').click()
await page.getByText('Versie 3.').waitFor()
// De echte map is per pc anders; toon de map zoals die er op Windows uitziet.
await page.getByText(work).evaluate((e) => { e.textContent = 'C:\\Users\\naam\\AppData\\Roaming\\DRP' })
// Bij de allereerste start staat de sleutel nog in een bestand; daarna ziet het er zo uit.
await page.getByText('nog in een bestand in deze map').evaluate((e) => { e.textContent = 'Versleuteld. De sleutel staat in de beveiligde opslag van deze pc.' })
await shot('over', { mark: [button('Back-up maken'), button('Sleutel tonen'), button('Nu controleren')] })
await app.close()
console.log(`Klaar: ${shots}`)
