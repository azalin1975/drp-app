import type { DatabaseSync } from 'node:sqlite'

const stamps = `created TEXT NOT NULL DEFAULT (datetime('now')), modified TEXT NOT NULL DEFAULT (datetime('now'))`

/**
 * Het schema van DRP 2.2.1 (install.sql plus de kolommen die updateDatabase() later toevoegde),
 * omgezet naar SQLite. Voeg wijzigingen toe als nieuwe migratie; pas een uitgebrachte nooit aan.
 */
const migrations: string[] = [
  `
  CREATE TABLE category (
    nr INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE, alias TEXT NOT NULL,
    ${stamps}, UNIQUE (name, alias)
  ) STRICT;
  CREATE TABLE competition (
    nr INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
    contribution_limit INTEGER NOT NULL DEFAULT 0 CHECK (contribution_limit >= 0),
    eventdate TEXT NOT NULL, ordering INTEGER NOT NULL, ${stamps}
  ) STRICT;
  CREATE TABLE club (nr INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE) STRICT;
  CREATE TABLE department (nr INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE) STRICT;
  CREATE TABLE district (nr INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE UNIQUE) STRICT;
  CREATE TABLE participant (
    nr INTEGER PRIMARY KEY, firstname TEXT NOT NULL, middlename TEXT NOT NULL DEFAULT '', lastname TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '', ucicode TEXT NOT NULL DEFAULT '', uci_id INTEGER, ${stamps}
  ) STRICT;
  CREATE INDEX idx_participant_name ON participant (lastname COLLATE NOCASE, firstname COLLATE NOCASE);
  CREATE INDEX idx_participant_uciid ON participant (uci_id);
  CREATE TABLE participantlicense (
    nr INTEGER NOT NULL, description TEXT NOT NULL DEFAULT '', year INTEGER NOT NULL, barcode INTEGER NOT NULL,
    participant_nr INTEGER NOT NULL REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE, ${stamps},
    PRIMARY KEY (barcode, year), UNIQUE (year, participant_nr), UNIQUE (nr, year)
  ) STRICT;
  CREATE INDEX idx_license_participant ON participantlicense (participant_nr);
  CREATE TABLE participantbasiclicense (
    barcode INTEGER NOT NULL, year INTEGER NOT NULL,
    participant_nr INTEGER NOT NULL REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE, ${stamps},
    PRIMARY KEY (barcode, year), UNIQUE (year, participant_nr)
  ) STRICT;
  CREATE INDEX idx_basiclicense_participant ON participantbasiclicense (participant_nr);
  -- participant_nr 0 betekent: (nog) niet aan een deelnemer gekoppeld. Daarom geen foreign key.
  -- type: 0 geimporteerd, 1 dummy, 2 huur, 3 overig, 4 eigen. state: 1 actief, 0 uitgeschakeld.
  CREATE TABLE participantchip (
    code TEXT NOT NULL, participant_nr INTEGER NOT NULL DEFAULT 0, type INTEGER NOT NULL CHECK (type BETWEEN 0 AND 4),
    state INTEGER NOT NULL DEFAULT 1 CHECK (state IN (0, 1)), ${stamps}, PRIMARY KEY (code, participant_nr)
  ) STRICT;
  CREATE INDEX idx_chip_participant ON participantchip (participant_nr);
  CREATE TABLE participantclublink (
    participant_nr INTEGER NOT NULL REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    club_nr INTEGER NOT NULL REFERENCES club (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    type INTEGER NOT NULL, PRIMARY KEY (participant_nr, club_nr)
  ) STRICT;
  CREATE INDEX idx_clublink_club ON participantclublink (club_nr);
  CREATE TABLE participantdepartmentlink (
    participant_nr INTEGER PRIMARY KEY REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    department_nr INTEGER NOT NULL REFERENCES department (nr) ON DELETE CASCADE ON UPDATE CASCADE
  ) STRICT;
  CREATE TABLE participantdistrictlink (
    participant_nr INTEGER PRIMARY KEY REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    district_nr INTEGER NOT NULL REFERENCES district (nr) ON DELETE CASCADE ON UPDATE CASCADE
  ) STRICT;
  CREATE TABLE subscription (
    nr INTEGER PRIMARY KEY AUTOINCREMENT,
    competition_nr INTEGER NOT NULL REFERENCES competition (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    category_nr INTEGER NOT NULL REFERENCES category (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    participant_nr INTEGER NOT NULL REFERENCES participant (nr) ON DELETE CASCADE ON UPDATE CASCADE,
    ordering INTEGER NOT NULL CHECK (ordering > 0),
    UNIQUE (competition_nr, category_nr, participant_nr), UNIQUE (competition_nr, category_nr, ordering)
  ) STRICT;
  CREATE INDEX idx_subscription_category ON subscription (category_nr);
  CREATE INDEX idx_subscription_participant ON subscription (participant_nr);
  -- Het bedrag staat in centen, zodat er geen afrondingsfouten ontstaan.
  CREATE TABLE sponsor (
    nr INTEGER PRIMARY KEY AUTOINCREMENT, company_name TEXT NOT NULL, company_location TEXT NOT NULL DEFAULT '',
    company_slogan TEXT NOT NULL DEFAULT '', contribution_cents INTEGER NOT NULL DEFAULT 0,
    contact_firstname TEXT NOT NULL DEFAULT '', contact_middlename TEXT NOT NULL DEFAULT '',
    contact_lastname TEXT NOT NULL DEFAULT '', contact_address TEXT NOT NULL DEFAULT '',
    contact_zipcode TEXT NOT NULL DEFAULT '', contact_city TEXT NOT NULL DEFAULT '',
    contact_phone TEXT NOT NULL DEFAULT '', ${stamps}
  ) STRICT;
  CREATE TABLE contribution (
    nr INTEGER PRIMARY KEY AUTOINCREMENT,
    competition_nr INTEGER NOT NULL REFERENCES competition (nr) ON DELETE CASCADE,
    sponsor_nr INTEGER NOT NULL REFERENCES sponsor (nr) ON DELETE CASCADE,
    category_nr INTEGER NOT NULL REFERENCES category (nr) ON DELETE CASCADE,
    params TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(params)), ${stamps},
    UNIQUE (competition_nr, category_nr, sponsor_nr)
  ) STRICT;
  CREATE INDEX idx_contribution_sponsor ON contribution (sponsor_nr);
  CREATE INDEX idx_contribution_category ON contribution (category_nr);
  CREATE TABLE importlog (
    nr INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, imported TEXT NOT NULL DEFAULT (datetime('now'))
  ) STRICT;
  `
]

export const schemaVersion = migrations.length

export function migrate(db: DatabaseSync): void {
  const current = Number(db.prepare('PRAGMA user_version').get()!.user_version)
  if (current > schemaVersion) {
    throw new Error('Deze gegevens zijn gemaakt met een nieuwere versie van DRP. Installeer eerst de nieuwste versie.')
  }
  for (let i = current; i < schemaVersion; i++) {
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec(migrations[i])
      db.exec(`PRAGMA user_version = ${i + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
}
