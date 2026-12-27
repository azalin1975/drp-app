import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, expect, test } from 'vitest'
import { Chips, dummyCode } from '../src/main/chips'
import { decode, parseCsv, writeCsv } from '../src/main/csv'
import { buildSheet, toExcel, toHtml } from '../src/main/export'
import { Importer } from '../src/main/import'
import { Participants } from '../src/main/participants'
import { Store } from '../src/main/store'
import { Subscriptions } from '../src/main/subscriptions'
import { chipTypes, type ExportRequest } from '../src/shared/types'

const head = 'bondslidnummer;voornaam;tussenvoegsel;achternaam;woonplaats;licentienummer;licentiejaar;UCICode;licentie_barcode;district;afdeling;licentieomschrijving;verenigingen;sponsoren;chips;basis_barcode'
const list = [
  head,
  '101;josé;van der;voorbeeld;ERGENSHUIZEN;501;2014;NED19900101;2014000000501;Zuid-Oost;Zuid;elite zonder contract;TC Test, WV Proef;;FG-10001,FG-10002;2014000000101',
  '102;Anna;;Tester;UTRECHT;;;NED19920202;;;;;WV Proef;;;2014000000102',
  ';Zonder;;Nummer;X;;;;;;;;;;;'
].join('\r\n')

let store: Store
let participants: Participants
let importer: Importer
let chips: Chips
let subscriptions: Subscriptions
beforeEach(() => {
  store = new Store(':memory:').open()
  participants = new Participants(store)
  importer = new Importer(store)
  chips = new Chips(store)
  subscriptions = new Subscriptions(store)
})
const load = (text: string) => importer.load('lijst.csv', Buffer.from(text, 'latin1'))
const find = (text: string) =>
  participants.search({ text, sort: 'name', descending: false, offset: 0, limit: 50 }).items.map((p) => p.nr)
function race() {
  const competitionNr = store.saveCompetition({ name: 'Ronde, één', eventdate: '2027-01-10', contributionLimit: 0 })
  const categoryNr = store.saveCategory({ name: 'Elite', alias: '' })
  return { competitionNr, categoryNr }
}

test('csv: aanhalingstekens, regeleinden, tekenset', () => {
  expect(parseCsv('a;"b;""c""\nd"\r\n\r\n1;2')).toEqual([['a', 'b;"c"\nd'], ['1', '2']])
  expect(decode(Buffer.from('é', 'latin1'))).toBe('é')
  expect(decode(Buffer.from('\ufeffé'))).toBe('é')
  expect(writeCsv([['é', 'a,b', 'ł ő', '"x"']])).toEqual(Buffer.from('é,"a,b",? o,"""x"""\n', 'latin1'))
})

test('import: voorbeeld, nieuwe deelnemers en alle gekoppelde gegevens', () => {
  expect(load(list)).toEqual({ filename: 'lijst.csv', rows: 2, skipped: 1, existing: 0, missing: ['uci_id'] })
  expect(importer.run()).toMatchObject({ added: 2, updated: 0 })
  expect(importer.last()?.filename).toBe('lijst.csv')
  expect(participants.get(101)).toMatchObject({
    firstname: 'José', middlename: 'van der', lastname: 'Voorbeeld', uciId: null, district: 'Zuid-Oost', department: 'Zuid',
    clubs: [{ name: 'TC Test', imported: true }, { name: 'WV Proef', imported: true }],
    licenses: [{ nr: 501, year: 2014, barcode: 2014000000501, description: 'elite zonder contract' }],
    basicLicenses: [{ year: 2014, barcode: 2014000000101 }],
    chips: [{ code: 'FG-10001', type: 0, state: 1 }, { code: 'FG-10002', type: 0, state: 1 }]
  })
})

test('import: opnieuw importeren werkt bij en bewaart eigen toevoegingen', () => {
  load(list)
  importer.run()
  chips.setState('FG-10001', 101, false)
  chips.add({ code: 'HH-00001', type: chipTypes.private, participantNr: 101 })
  participants.addClub(101, 'Eigen Club')
  load(list.replace(',FG-10002', '').replace('TC Test, ', '').replace('ERGENSHUIZEN', 'ELDERS'))
  expect(importer.run()).toMatchObject({ added: 0, updated: 2 })
  const p = participants.get(101)
  expect(p.city).toBe('ELDERS')
  expect(p.chips).toEqual([{ code: 'FG-10001', type: 0, state: 0 }, { code: 'HH-00001', type: 4, state: 1 }])
  expect(p.clubs.map((c) => c.name)).toEqual(['WV Proef', 'Eigen Club'])
  // Ontbrekende kolommen laten bestaande gegevens met rust.
  load('bondslidnummer,voornaam,achternaam\n101,José,Anders')
  importer.run()
  expect(participants.get(101)).toMatchObject({ lastname: 'Anders', city: 'ELDERS', chips: { length: 2 }, clubs: { length: 2 } })
})

test('import: zonder kopregel, en een verkeerd bestand', () => {
  expect(load(list.split('\r\n').slice(1).join('\n')).rows).toBe(2)
  expect(() => load('a;b\n1;2')).toThrow('geen deelnemerslijst')
  expect(() => load('')).toThrow('leeg')
  expect(() => importer.run()).toThrow('Kies eerst')
})

test('zoeken: naam zonder accent, nummers, barcodes en transponder', () => {
  load(list)
  importer.run()
  expect(find('jose voor')).toEqual([101])
  expect(find('v%beeld')).toEqual([101])
  expect(find('501')).toEqual([101])
  expect(find('2014000000102')).toEqual([102])
  expect(find('fg-10002')).toEqual([101])
  expect(find('')).toEqual([102, 101])
  expect(find('a_a')).toEqual([])
})

test('deelnemer: controle, nummer wijzigen en verwijderen', () => {
  load(list)
  importer.run()
  const p = participants.get(101)
  expect(() => participants.save({ ...p, nr: 102 })).toThrow('al in gebruik')
  expect(() => participants.save({ ...p, originalNr: undefined })).toThrow('al in gebruik')
  participants.save({ ...p, nr: 103, district: 'Nieuw' })
  expect(participants.get(103)).toMatchObject({ district: 'Nieuw', chips: { length: 2 }, licenses: { length: 1 } })
  expect(() => participants.saveLicense(102, { nr: 501, year: 2014, barcode: 5 })).toThrow('andere deelnemer')
  participants.saveLicense(102, { nr: 502, year: 2027, barcode: 5, description: 'x' })
  chips.add({ code: 'HV-00001', type: chipTypes.rented, participantNr: 103 })
  participants.remove(103)
  expect(() => participants.get(103)).toThrow('bestaat niet')
  expect(chips.list()).toMatchObject([{ code: 'HV-00001', participantNr: 0 }])
})

test('vereniging verwijderen raakt alleen deze deelnemer', () => {
  load(list)
  importer.run()
  for (const nr of [101, 102]) participants.addClub(nr, 'Samen')
  participants.removeClub(101, participants.get(101).clubs.find((c) => c.name === 'Samen')!.nr)
  expect(participants.get(101).clubs.map((c) => c.name)).not.toContain('Samen')
  expect(participants.get(102).clubs.map((c) => c.name)).toContain('Samen')
})

test('transponders: regels per type', () => {
  load(list)
  importer.run()
  expect([1, 9, 10, 11, 98].map(dummyCode)).toEqual(['GT-00001', 'GT-00009', 'GT-11110', 'GT-11111', 'GT-99998'])
  expect(chips.nextDummy()).toBe('GT-00001')
  chips.add({ code: 'gt-00001', type: chipTypes.dummy, participantNr: 101 })
  expect(chips.nextDummy()).toBe('GT-00002')
  expect(() => chips.add({ code: 'GT-00001', type: chipTypes.dummy, participantNr: 102 })).toThrow('andere deelnemer')
  expect(() => chips.add({ code: 'AB-12345', type: chipTypes.custom, participantNr: 101 })).toThrow('bestaat uit')
  chips.add({ code: 'HV-00001', type: chipTypes.rented, participantNr: 0 })
  chips.add({ code: 'HV-00001', type: chipTypes.rented, participantNr: 101 })
  expect(() => chips.add({ code: 'HV-00001', type: chipTypes.rented, participantNr: 102 })).toThrow('andere deelnemer')
  expect(chips.releaseAll()).toBe(1)
  chips.add({ code: 'HV-00001', type: chipTypes.rented, participantNr: 102 })
  for (const participantNr of [101, 102]) chips.add({ code: 'KK-00001', type: chipTypes.custom, participantNr })
  chips.remove('FG-10001', 101)
  expect(participants.get(101).chips.map((c) => c.code)).toEqual(['FG-10001', 'FG-10002', 'GT-00001', 'KK-00001'])
  expect(chips.removeDummies()).toBe(1)
})

test('inschrijvingen: rugnummers en dubbele inschrijving', () => {
  load(list)
  importer.run()
  const r = race()
  const second = store.saveCategory({ name: 'Dames', alias: '' })
  expect(subscriptions.nextNumber(r.competitionNr, r.categoryNr)).toBe(1)
  const nr = subscriptions.save({ ...r, participantNr: 101, ordering: 7 })
  expect(subscriptions.nextNumber(r.competitionNr, second)).toBe(8)
  expect(() => subscriptions.save({ ...r, participantNr: 101, ordering: 8 })).toThrow('al ingeschreven')
  expect(() => subscriptions.save({ ...r, participantNr: 102, ordering: 7 })).toThrow('al bezet')
  subscriptions.save({ ...r, categoryNr: second, participantNr: 101, ordering: 7 })
  expect(subscriptions.save({ ...r, nr, participantNr: 101, ordering: 9 })).toBe(nr)
  subscriptions.remove([nr])
  expect(subscriptions.list(r.competitionNr)).toMatchObject([{ categoryNr: second, name: 'José van der Voorbeeld' }])
})

test('export: MyLaps, printlijst, eigen kolommen', async () => {
  load(list)
  importer.run()
  const r = race()
  subscriptions.save({ ...r, participantNr: 101, ordering: 1 })
  subscriptions.save({ ...r, participantNr: 102, ordering: 2 })
  const base: ExportRequest = { competitionNr: r.competitionNr, layout: 'mylapsField', format: 'csv', suffix: 'Start lijst' }
  const sheet = buildSheet(store, base)
  expect(sheet.filename).toBe('ronde-een-10-01-2027-start-lijst')
  expect(sheet.lines[1].cells).toEqual([
    '2014000000501', '1', 'José van der', 'Voorbeeld', 'Elite', '', '', 'FG-10001', 'FG-10002', '', '101', 'ERGENSHUIZEN',
    'NED19900101', '501', '', 'TC Test', '', ''
  ])
  expect(sheet.lines[2].cells[0]).toBe('2014000000102')
  expect(buildSheet(store, { ...base, layout: 'mylapsCriterium' }).lines[1].cells[4]).toBe('Elite Zonder Contract')
  expect(buildSheet(store, { ...base, layout: 'custom', columns: ['voornaam', 'barcode'] }).lines).toEqual([
    { kind: 'head', cells: ['barcode', 'voornaam'] },
    { kind: 'row', cells: ['2014000000501', 'José van der'] },
    { kind: 'row', cells: ['2014000000102', 'Anna'] }
  ])
  const simple = buildSheet(store, { ...base, layout: 'simple', categoryNr: r.categoryNr })
  expect(simple.lines.map((l) => l.kind)).toEqual(['title', 'date', 'blank', 'group', 'row', 'row'])
  expect(toHtml({ ...simple, title: '<b>' })).toContain('&#60;b&#62;')
  expect((await toExcel(simple)).subarray(0, 2).toString()).toBe('PK')
  expect(() => buildSheet(store, { ...base, subscriptionNrs: [] })).toThrow('geen inschrijvingen')
})

// Alleen lokaal: DRP_LIJST wijst naar een echte ledenlijst. Die staat nooit in de repo.
const real = process.env.DRP_LIJST
test.runIf(real && existsSync(real))('echte ledenlijst importeren en snel doorzoeken', () => {
  const bytes = readFileSync(real!)
  const preview = importer.load('lijst.csv', bytes)
  let start = performance.now()
  const result = importer.run()
  const seconds = (performance.now() - start) / 1000
  start = performance.now()
  find('jan de')
  const search = performance.now() - start
  const count = (t: string) => store.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()!.n
  console.log(JSON.stringify({ preview, result, seconds, search, tabellen: Object.fromEntries(
    ['participant', 'participantlicense', 'participantbasiclicense', 'participantchip', 'club', 'district', 'department'].map((t) => [t, count(t)])) }))
  importer.load('lijst.csv', bytes)
  expect(importer.run()).toMatchObject({ added: 0, updated: result.added })
  expect(result.added).toBe(preview.rows)
})
