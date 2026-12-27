// Start de gebouwde app en loopt de basisschermen door. Gebruik: xvfb-run node test/app.e2e.mjs [map voor schermafbeeldingen]
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { _electron } from 'playwright-core'

const shots = process.argv[2]
const env = { ...process.env, DRP_DATA: mkdtempSync(join(tmpdir(), 'drp-')) }
const netlog = join(env.DRP_DATA, 'netlog.json')
const launch = () => _electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu', `--log-net-log=${netlog}`], env })
const closeAndCheckOffline = async () => {
  await app.close()
  // De app mag buiten de updatecontrole niets op het internet opvragen.
  const urls = readFileSync(netlog, 'utf8').match(/"url":"(https?|wss?):[^"]*/g) ?? []
  assert.deepEqual(urls.filter((url) => !url.includes('//127.0.0.1')), [])
}
let app = await launch()
let page = await app.firstWindow()
const errors = []
page.setDefaultTimeout(5000)
process.on('uncaughtException', async (e) => {
  console.error(e, errors)
  if (shots) await page.screenshot({ path: join(shots, 'mislukt.png') })
  process.exit(1)
})
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (name) => shots && page.screenshot({ path: join(shots, `${name}.png`) })

async function addCompetition(name, date) {
  await page.getByRole('button', { name: 'Nieuwe wedstrijd' }).click()
  await page.getByRole('textbox', { name: 'Titel', exact: true }).fill(name)
  await page.getByLabel('Datum').fill(date)
  await page.getByRole('button', { name: 'Opslaan' }).click()
  await page.getByText(name, { exact: true }).waitFor()
}
await page.getByText('Nog geen wedstrijden').waitFor()
await shot('leeg')
await page.getByRole('button', { name: 'Nieuwe wedstrijd' }).click()
await page.getByRole('button', { name: 'Opslaan' }).click()
await page.getByRole('alert').waitFor()
await shot('fout')
await page.getByRole('button', { name: 'Annuleren' }).click()
await addCompetition('Veldrit van het Voorbeeld', '2027-01-10')
await addCompetition('Voorjaarscriterium', '2027-04-18')
await addCompetition('Avondronde', '2027-06-03')
await page.getByRole('button', { name: 'Avondronde omhoog' }).click()
const titles = () => page.locator('.rows strong').allTextContents()
await page.waitForFunction(() => document.querySelectorAll('.rows strong')[1]?.textContent === 'Avondronde')
await shot('wedstrijden')
await page.emulateMedia({ colorScheme: 'dark' })
await shot('donker')
await page.emulateMedia({ colorScheme: 'light' })
await page.getByRole('button', { name: 'Voorjaarscriterium verwijderen' }).click()
await page.getByRole('button', { name: 'Verwijderen', exact: true }).last().click()
await page.waitForFunction(() => document.querySelectorAll('.rows strong').length === 2)
await page.getByRole('button', { name: 'Categorieën' }).click()
await page.getByRole('button', { name: 'Nieuwe categorie' }).click()
await page.getByRole('textbox', { name: 'Titel', exact: true }).fill('Élite / Beloften')
await shot('categorie')
await page.getByRole('button', { name: 'Opslaan' }).click()
await page.getByText('elite-beloften').waitFor()

// Deelnemers importeren uit een verzonnen lijst
const work = mkdtempSync(join(tmpdir(), 'drp-werk-'))
const names = ['Sanne', 'Daan', 'Emma', 'Lucas', 'José', 'Noor', 'Bram', 'Lotte', 'Thijs', 'Fleur', 'Ruben', 'Iris']
const lines = names.map((n, i) => `${1001 + i};${n};${i % 3 ? '' : 'van der'};Voorbeeld${i};PROEFDORP;${501 + i};2026;NED200001${10 + i};${2026000000501 + i};Zuid;Midden;elite zonder contract;WV Proef;;FG-${10001 + i};${2026000001001 + i}`)
const csv = join(work, 'leden.csv')
writeFileSync(csv, Buffer.from(['bondslidnummer;voornaam;tussenvoegsel;achternaam;woonplaats;licentienummer;licentiejaar;UCICode;licentie_barcode;district;afdeling;licentieomschrijving;verenigingen;sponsoren;chips;basis_barcode', ...lines].join('\n'), 'latin1'))
await app.evaluate(({ dialog }, { csv, work, sep }) => {
  dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [csv] })
  dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: `${work}${sep}${o.defaultPath.split(/[\\/]/).pop()}` })
}, { csv, work, sep })
const button = (name, options) => page.getByRole('button', { name, ...options })
await button('Deelnemers').click()
await button('Importeren').click()
await page.getByText('bevat 12 deelnemers').waitFor()
await shot('import')
await page.getByRole('dialog').getByRole('button', { name: 'Importeren' }).click()
await page.getByText('12 toegevoegd').waitFor()
await shot('deelnemers')
await page.getByRole('searchbox').fill('jose')
await page.getByText('1–1 van 1').waitFor()
await button('José Voorbeeld4').click()
await page.getByLabel('Tussenvoegsel').fill('de')
await button('Opslaan').click()
await page.getByText('is opgeslagen').waitFor()
await shot('deelnemer')
await button('Deelnemers').first().click()

await button('Transponders').click()
await button('Nieuwe transponder').click()
await page.getByLabel('Code').fill('hv-00001')
await button('Toevoegen', { exact: true }).click()
await page.getByText('HV-00001').waitFor()
await shot('transponders')

// Inschrijven zoals met een barcodescanner: code en Enter, daarna nog een keer Enter
await button('Wedstrijden').click()
await button('Inschrijvingen van Avondronde').click()
const scan = page.getByRole('searchbox', { name: 'Deelnemer zoeken' })
await scan.fill('2026000000501')
await scan.press('Enter')
await page.getByRole('combobox', { name: 'Categorie' }).selectOption({ label: 'Élite / Beloften' })
await page.getByRole('complementary').getByRole('button', { name: 'Toevoegen' }).click()
await page.getByLabel('Code').fill('HV-00001')
await page.getByRole('dialog').getByRole('button', { name: 'Toevoegen' }).click()
await page.getByRole('complementary').getByText('HV-00001').waitFor()
await button('Inschrijven', { exact: true }).click()
await page.getByText('met rugnummer 1.').waitFor()
for (const [i, code] of ['2026000001002', '2026000000503', '2026000000505'].entries()) {
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Deelnemer zoeken')
  await page.keyboard.type(code)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.textContent === 'Inschrijven')
  if (i === 2) await shot('inschrijven')
  await page.keyboard.press('Enter')
  await page.getByText(`met rugnummer ${i + 2}.`).waitFor()
}
for (const [layout, format] of [['mylapsField', 'csv'], ['simple', 'pdf'], ['mylapsCriterium', 'pdf'], ['custom', 'xlsx']]) {
  await button('Exporteren').click()
  await page.getByLabel('Indeling').selectOption(layout)
  await page.getByLabel('Bestandsformaat').selectOption(format)
  await page.getByLabel('Toevoeging').fill(layout)
  if (layout === 'custom') { await page.getByText('Kolommen kiezen').click(); await shot('export') }
  await page.getByRole('dialog').getByRole('button', { name: 'Exporteren' }).click()
  const file = join(work, `avondronde-03-06-2027-${layout.toLowerCase()}.${format}`)
  await page.getByText(`Opgeslagen als ${file}`).waitFor()
  const bytes = readFileSync(file)
  assert.equal(bytes.subarray(0, 2).toString(), { csv: 'Ba', pdf: '%P', xlsx: 'PK' }[format])
  if (format === 'csv') {
    const rows = bytes.toString('latin1').trim().split('\n')
    assert.equal(rows.length, 5)
    assert.equal(rows[1], '2026000000501,1,Sanne van der,Voorbeeld0,Elite-beloften,,,FG-10001,HV-00001,,1001,PROEFDORP,NED20000110,501,,WV Proef,,')
  }
  if (shots) writeFileSync(join(shots, `${layout}.${format}`), bytes)
}
await shot('inschrijvingen')
await page.getByLabel('Sanne van der Voorbeeld0 selecteren').check()
await button('Verwijderen (1)').click()
await page.getByRole('dialog').getByRole('button', { name: 'Verwijderen' }).click()
await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 3)

await button('Over DRP').click()
await page.getByText('Opgedragen aan Willem van Niel').waitFor()
const line = () => page.getByText('Alex van Niel').textContent()
assert.equal(await line(), `Copyright © ${new Date().getFullYear()} Alex van Niel`)
// Het jaartal volgt de klok van de pc.
await page.evaluate(() => { Date.prototype.getFullYear = () => 2031 })
await button('Categorieën').click()
await button('Over DRP').click()
assert.equal(await line(), 'Copyright © 2031 Alex van Niel')
await page.getByText('databaseversie').waitFor()
await shot('over')
await closeAndCheckOffline()

app = await launch()
page = await app.firstWindow()
await page.getByText('Avondronde').waitFor()
assert.deepEqual(await titles(), ['Veldrit van het Voorbeeld', 'Avondronde'])
await closeAndCheckOffline()
assert.deepEqual(errors, [])
console.log('ok')
