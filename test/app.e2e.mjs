// Start de gebouwde app en loopt de basisschermen door. Gebruik: xvfb-run node test/app.e2e.mjs [map voor schermafbeeldingen]
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron } from 'playwright-core'

const shots = process.argv[2]
const env = { ...process.env, DRP_DATA: mkdtempSync(join(tmpdir(), 'drp-')) }
const launch = () => _electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu'], env })
let app = await launch()
let page = await app.firstWindow()
const errors = []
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
await page.getByRole('button', { name: 'Over DRP' }).click()
await page.getByText('databaseversie').waitFor()
await shot('over')
await app.close()

app = await launch()
page = await app.firstWindow()
await page.getByText('Avondronde').waitFor()
assert.deepEqual(await titles(), ['Veldrit van het Voorbeeld', 'Avondronde'])
await app.close()
assert.deepEqual(errors, [])
console.log('ok')
