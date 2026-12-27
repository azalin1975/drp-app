import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { Category } from '../../shared/types'
import { Empty, ErrorBar, Field, FormDialog, Page, useList } from './ui'

export function Categories() {
  const { items, error, reload } = useList(() => window.drp.call('categories.list'))
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const [removing, setRemoving] = useState<Category | null>(null)
  return (
    <Page
      title="Categorieën"
      help="categories"
      action={<button className="primary" onClick={() => setEditing('new')}><Plus />Nieuwe categorie</button>}
    >
      <ErrorBar text={error} />
      {items?.length === 0 && (
        <Empty title="Nog geen categorieën" text="Voeg de categorieën toe waarin deelnemers kunnen starten, zoals Nieuwelingen of Elite." />
      )}
      {!!items?.length && (
        <ul className="rows">
          {items.map((c) => (
            <li key={c.nr}>
              <div className="main">
                <strong>{c.name}</strong>
                <span>Alias in MyLaps: {c.alias}</span>
              </div>
              <span className="meta">{c.subscriptions === 1 ? '1 inschrijving' : `${c.subscriptions} inschrijvingen`}</span>
              <div className="actions">
                <button className="icon" aria-label={`${c.name} bewerken`} title="Bewerken" onClick={() => setEditing(c)}><Pencil /></button>
                <button className="icon" aria-label={`${c.name} verwijderen`} title="Verwijderen" onClick={() => setRemoving(c)}><Trash2 /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <Editor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={reload} />}
      {removing && (
        <FormDialog
          title={`${removing.name} verwijderen?`}
          help="categoryRemove"
          submit="Verwijderen"
          danger
          onClose={() => setRemoving(null)}
          onSubmit={async () => {
            await window.drp.call('categories.remove', removing.nr)
            await reload()
          }}
        >
          <p>De inschrijvingen en sponsorbijdragen in deze categorie worden bij alle wedstrijden verwijderd. Dit kun je niet ongedaan maken.</p>
        </FormDialog>
      )}
    </Page>
  )
}

function Editor({ item, onClose, onSaved }: { item: Category | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [name, setName] = useState(item?.name ?? '')
  const [alias, setAlias] = useState(item?.alias ?? '')
  return (
    <FormDialog
      title={item ? 'Categorie bewerken' : 'Nieuwe categorie'}
      help="category"
      submit="Opslaan"
      onClose={onClose}
      onSubmit={async () => {
        await window.drp.call('categories.save', { nr: item?.nr, name, alias })
        await onSaved()
      }}
    >
      <Field label="Titel"><input value={name} maxLength={50} autoFocus onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Alias" hint="Deze naam komt in de MyLaps-export. Laat leeg om de titel te gebruiken.">
        <input value={alias} maxLength={25} onChange={(e) => setAlias(e.target.value)} />
      </Field>
    </FormDialog>
  )
}
