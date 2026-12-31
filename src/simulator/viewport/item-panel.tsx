import { useLayoutEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { bodyHeight, type Body } from '../scene/model'
import { bodyDimensions, bodyTransformValues } from '../commands/transforms'
import { meshSelectionPosition } from '../commands/mesh'
import { moveAxes, type MoveAxis, type TransformProperty } from '../scene/types'

export type ItemProperty = TransformProperty | 'dimensions'
type Row = { property: ItemProperty; label: string; values: number[]; unit: string }

function itemTransforms(body: Body): Row[] {
  const { scale, rotation } = bodyTransformValues(body)
  return [
    { property: 'location', label: 'Location', values: [body.x, -body.y, bodyHeight(body)], unit: 'm' },
    { property: 'rotation', label: 'Rotation', values: rotation, unit: '°' },
    { property: 'scale', label: 'Scale', values: scale, unit: '' },
    { property: 'dimensions', label: 'Dimensions', values: bodyDimensions(body, scale), unit: 'm' },
  ]
}

export function ItemPanel({ selected, propertyInView, onSetDimension, onSetTransform, dimensionsLocked,
  editMode = false, vertices = [], local = true, onSpace }: {
  selected?: Body; propertyInView?: ItemProperty; editMode?: boolean; vertices?: string[]; local?: boolean
  onSetDimension?: (axis: MoveAxis, input: string) => boolean
  onSetTransform?: (property: TransformProperty, axis: MoveAxis, input: string) => boolean
  dimensionsLocked?: boolean; onSpace?: (local: boolean) => void
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const hasSelection = Boolean(selected && (!editMode || vertices.length))
  useLayoutEffect(() => {
    const content = contentRef.current
    const row = rowRef.current
    if (content && row) {
      const clipped = row.getBoundingClientRect().bottom - content.getBoundingClientRect().bottom
      if (clipped > 0) content.scrollTop += clipped
    }
  }, [hasSelection, propertyInView])

  const transforms: Row[] = !selected ? [] : !editMode ? itemTransforms(selected) : !vertices.length ? [] : [
    { property: 'location', label: vertices.length === 1 ? 'Vertex' : 'Median', values: meshSelectionPosition(selected, vertices, local), unit: 'm' },
  ]
  return <aside className="practice-item" aria-label="Panel Item">
    <div className="viewport-item-content" ref={contentRef}>
      <details open>
      <summary><ChevronDown size={12} aria-hidden="true" /> Transform</summary>
      {editMode && hasSelection && <div className="viewport-item-space">
        <button type="button" aria-pressed={!local} onClick={() => onSpace?.(false)}>Global</button>
        <button type="button" aria-pressed={local} onClick={() => onSpace?.(true)}>Local</button>
      </div>}
      {hasSelection ? <dl>{transforms.map(({ property, label, values, unit }) => <div key={property} data-transform-property={property}
        ref={property === propertyInView ? rowRef : undefined}>
        <dt>{label}</dt>
        <dd>{values.map((value, index) => {
          const axis = moveAxes[index]
          const setter = property === 'dimensions' ? onSetDimension : onSetTransform && ((axis: MoveAxis, input: string) => onSetTransform(property, axis, input))
          const display = property === 'scale' ? value.toFixed(3) : String(Number(value.toFixed(4)))
          return <span key={axis}><b>{axis}</b>{setter
            ? <><input key={value} aria-label={`${label} ${axis}`}
              defaultValue={display} disabled={dimensionsLocked} onFocus={event => event.currentTarget.select()}
              onBlur={event => { event.currentTarget.value = event.currentTarget.defaultValue }} onKeyDown={event => {
                if (event.key !== 'Enter' && event.key !== 'Escape') return
                event.preventDefault()
                event.stopPropagation()
                if (event.key === 'Escape' || setter(axis, event.currentTarget.value)) event.currentTarget.blur()
              }} />{unit && <small aria-hidden="true">{unit}</small>}</> : `${display}${unit}`}</span>
        })}</dd>
      </div>)}</dl> : <p>Nothing selected</p>}
      </details>
    </div>
    <div className="viewport-item-tabs" aria-hidden="true"><span>Item</span><span>Tool</span><span>View</span></div>
  </aside>
}
