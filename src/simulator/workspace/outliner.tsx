import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { Box, ChevronDown, ChevronRight, Eye, EyeOff, Folder, ListTree, Search } from 'lucide-react'
import type { Body } from '../scene/model'

type OutlinerProps = {
  bodies: readonly Body[]
  activeId?: number
  editable: boolean
  onSelect: (ids: Set<number>, activeId?: number) => void
  onVisibility: (id: number) => void
  onRename: (id: number, name: string) => void
  onDelete: () => void
  onUndo: () => void
}

export function Outliner({ bodies, activeId, editable, onSelect, onVisibility, onRename, onDelete, onUndo }: OutlinerProps) {
  const [query, setQuery] = useState('')
  const [sceneOpen, setSceneOpen] = useState(true)
  const [collectionOpen, setCollectionOpen] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null)
  const [contextId, setContextId] = useState<number | null>(null)
  const panel = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const term = query.trim().toLowerCase()
  const objects = bodies.filter(body => body.name.toLowerCase().includes(term))
    .sort((left, right) => left.name.localeCompare(right.name, undefined, { numeric: true }))
  const selectedIds = bodies.filter(body => body.selected).map(body => body.id)
  const active = bodies.find(body => body.id === activeId)

  function choose(id: number, event: MouseEvent<HTMLButtonElement>) {
    const selection = new Set(event.ctrlKey ? selectedIds : [])
    if (event.shiftKey) {
      const visible = objects.filter(body => !body.hidden)
      const end = visible.findIndex(body => body.id === id)
      const start = visible.findIndex(body => body.id === activeId)
      const anchor = start === -1 ? end : start
      visible.slice(Math.min(anchor, end), Math.max(anchor, end) + 1).forEach(body => selection.add(body.id))
    } else if (selection.has(id)) selection.delete(id)
    else selection.add(id)
    const preferred = selection.has(id) ? id : activeId
    onSelect(selection, preferred !== undefined && selection.has(preferred) ? preferred : undefined)
  }

  function startRename(body: Body) {
    setContextId(null)
    setRenaming({ id: body.id, name: body.name })
  }

  function deleteSelection() {
    onDelete()
    setContextId(null)
    panel.current?.focus({ preventScroll: true })
  }

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter') event.stopPropagation()
    if (event.ctrlKey && event.code === 'KeyF') {
      event.preventDefault()
      if (search.current?.getClientRects().length) search.current.focus()
      else {
        setMobileOpen(true)
        requestAnimationFrame(() => search.current?.focus())
      }
      return
    }
    if (event.altKey && event.code === 'KeyF') {
      event.preventDefault()
      setQuery('')
      return
    }
    if (event.target instanceof HTMLInputElement) return
    if (event.key === 'Escape') setContextId(null)
    if (!editable || event.repeat) return
    if (event.ctrlKey && !event.shiftKey && event.code === 'KeyZ') {
      event.preventDefault()
      onUndo()
    } else if (active && !event.ctrlKey && !event.altKey && !event.metaKey) {
      if (event.code === 'F2') {
        event.preventDefault()
        startRename(active)
      } else if (event.code === 'Delete' || event.code === 'KeyX') {
        event.preventDefault()
        deleteSelection()
      }
    }
  }

  const context = objects.find(body => body.id === contextId)
  return <section ref={panel} className="simulator-editor simulator-outliner" aria-labelledby="simulator-outliner-title"
    tabIndex={-1} data-expanded={mobileOpen} onKeyDown={handleKey} onPointerEnter={event => {
      if (event.pointerType === 'mouse' && !(document.activeElement instanceof HTMLInputElement) &&
        !event.currentTarget.contains(document.activeElement)) event.currentTarget.focus({ preventScroll: true })
    }} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setContextId(null)
    }}>
    <header className="outliner-header">
      <h2 id="simulator-outliner-title"><ListTree size={14} aria-hidden="true" /> Outliner</h2>
      <label className="outliner-search"><Search size={12} aria-hidden="true" />
        <input ref={search} aria-label="Szukaj w Outlinerze" placeholder="Search" value={query} onChange={event => {
          setQuery(event.target.value)
          if (event.target.value.trim()) { setSceneOpen(true); setCollectionOpen(true) }
        }} />
      </label>
      <button className="outliner-mobile-toggle" type="button" aria-label="Pokaż lub zwiń Outliner"
        aria-expanded={mobileOpen} aria-controls="simulator-outliner-tree" onClick={() => setMobileOpen(!mobileOpen)}>
        {mobileOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
      </button>
    </header>
    <div className="outliner-tree" id="simulator-outliner-tree" onClick={() => { if (contextId !== null) setContextId(null) }}>
      <button className="outliner-branch" type="button" aria-expanded={sceneOpen} onClick={() => setSceneOpen(!sceneOpen)}>
        {sceneOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} <ListTree size={13} /> Scene Collection
      </button>
      {sceneOpen && <div className="outliner-collection">
        <button className="outliner-branch" type="button" aria-expanded={collectionOpen} onClick={() => setCollectionOpen(!collectionOpen)}>
          {collectionOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />} <Folder size={13} /> Collection
        </button>
        {collectionOpen && <ul className="outliner-objects">
          {objects.map(body => <li className="outliner-object" key={body.id} data-selected={body.selected} data-active={body.id === activeId}>
            {editable && renaming?.id === body.id ? <input className="outliner-rename" aria-label="Nazwa obiektu w Outlinerze"
              value={renaming.name} autoFocus onFocus={event => event.currentTarget.select()}
              onChange={event => setRenaming({ id: body.id, name: event.target.value })} onBlur={() => setRenaming(null)}
              onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return
                event.preventDefault()
                event.stopPropagation()
                if (event.key === 'Enter') onRename(body.id, renaming.name)
                setRenaming(null)
                panel.current?.focus({ preventScroll: true })
              }} /> : <button className="outliner-name" type="button" title={body.name} aria-pressed={body.selected}
              disabled={!editable || body.hidden} onClick={event => choose(body.id, event)}
              onDoubleClick={() => startRename(body)} onContextMenu={event => {
                event.preventDefault()
                onSelect(new Set(body.selected ? selectedIds : [body.id]), body.id)
                setContextId(body.id)
              }}>
              <Box size={13} aria-hidden="true" /><span>{body.name}</span>
            </button>}
            <button type="button" className="outliner-eye" aria-label={`${body.hidden ? 'Pokaż' : 'Ukryj'} ${body.name}`}
              title={`${body.hidden ? 'Pokaż' : 'Ukryj'} ${body.name}`} disabled={!editable} onClick={() => onVisibility(body.id)}>
              {body.hidden ? <EyeOff size={13} aria-hidden="true" /> : <Eye size={13} aria-hidden="true" />}
            </button>
          </li>)}
        </ul>}
        {collectionOpen && !objects.length && <p className="outliner-empty">{term ? 'Brak pasujących obiektów' : 'Brak obiektów'}</p>}
      </div>}
    </div>
    {context && editable && <div className="outliner-context" role="group" aria-label="Operacje na obiekcie">
      <button type="button" onClick={() => startRename(context)}>Rename <kbd>F2</kbd></button>
      <button type="button" onClick={deleteSelection}>Delete <kbd>X</kbd></button>
    </div>}
  </section>
}
