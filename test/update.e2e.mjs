// Laat een geïnstalleerde oudere versie zich bijwerken. Gebruik: node test/update.e2e.mjs <pad naar de geïnstalleerde app>
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { _electron } from 'playwright-core'

const executablePath = process.argv[2]
const windows = process.platform === 'win32'
const asar = join(dirname(executablePath), 'resources', 'app.asar')
const launch = async () => {
  const app = await _electron.launch({ executablePath })
  const page = await app.firstWindow()
  page.setDefaultTimeout(120_000)
  return { app, page, info: await page.evaluate(() => window.drp.call('app.info')) }
}

const old = await launch()
console.log('Geïnstalleerd:', old.info.version)
await old.page.evaluate(() => window.drp.call('competitions.save', { name: 'Blijft bewaard', eventdate: '2027-01-10', contributionLimit: 0 }))
await old.page.getByRole('button', { name: 'Over DRP' }).click()
const download = old.page.getByRole('button', { name: 'Downloaden' })
// Een nieuwe release is niet altijd meteen overal op GitHub zichtbaar.
for (let i = 0; !(await download.isVisible()); i++) {
  assert.ok(i < 20, `Geen update gevonden: ${await old.page.getByRole('status').allTextContents()}`)
  await sleep(6000)
  const check = old.page.getByRole('button', { name: 'Nu controleren' })
  if (await check.isVisible() && await check.isEnabled()) await check.click()
}
await download.click()
const found = await old.page.getByText(/^Versie .* staat klaar om te installeren/).textContent()
const target = found.split(' ')[1]
console.log('Gedownload:', target)
assert.notEqual(target, old.info.version)
const closed = new Promise((done) => old.app.on('close', done))
await old.page.getByRole('button', { name: 'Installeren en herstarten' }).click().catch(() => {})
await Promise.race([closed, sleep(120_000).then(() => { throw new Error('De app sloot niet voor de installatie') })])

const updated = () => {
  try { return readFileSync(asar).includes(`"version": "${target}"`) } catch { return false }
}
for (let i = 0; !updated(); i++) {
  assert.ok(i < 90, 'De nieuwe versie is niet geïnstalleerd')
  await sleep(1000)
}
const running = () => {
  try { return execSync(windows ? 'tasklist /FI "IMAGENAME eq DRP.exe"' : 'pgrep -x drp', { encoding: 'utf8' }).match(windows ? /DRP\.exe/ : /\d/) !== null } catch { return false }
}
for (let i = 0; !running(); i++) {
  assert.ok(i < 60, 'De app is na het bijwerken niet opnieuw gestart')
  await sleep(1000)
}
console.log('Vanzelf opnieuw gestart')
await sleep(3000)
execSync(windows ? 'taskkill /F /IM DRP.exe' : 'pkill -x drp')
await sleep(2000)

const next = await launch()
assert.equal(next.info.version, target)
await next.page.getByText('Blijft bewaard').waitFor()
await next.app.close()
console.log('Bijgewerkt naar', target, 'met behoud van gegevens')
