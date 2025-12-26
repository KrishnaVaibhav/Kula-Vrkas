type LayoutAxis = 'vertical' | 'horizontal'
type LayoutSpec = {
  axis: LayoutAxis
  direction: 1 | -1
  distance: number
  spread: number
}

const defaultLayoutSpec: LayoutSpec = {
  axis: 'vertical',
  direction: 1,
  distance: 200,
  spread: 220,
}

const relationLayoutSpecs: Record<string, LayoutSpec> = {
  parent: { axis: 'vertical', direction: -1, distance: 220, spread: 240 },
  step_parent: { axis: 'vertical', direction: -1, distance: 220, spread: 240 },
  adoptive_parent: { axis: 'vertical', direction: -1, distance: 220, spread: 240 },
  grandparent: { axis: 'vertical', direction: -1, distance: 320, spread: 260 },
  ancestor: { axis: 'vertical', direction: -1, distance: 340, spread: 260 },
  child: { axis: 'vertical', direction: 1, distance: 220, spread: 240 },
  step_child: { axis: 'vertical', direction: 1, distance: 220, spread: 240 },
  adoptive_child: { axis: 'vertical', direction: 1, distance: 220, spread: 240 },
  grandchild: { axis: 'vertical', direction: 1, distance: 320, spread: 260 },
  descendant: { axis: 'vertical', direction: 1, distance: 340, spread: 260 },
  sibling: { axis: 'horizontal', direction: 1, distance: 260, spread: 90 },
  half_sibling: { axis: 'horizontal', direction: 1, distance: 260, spread: 90 },
  cousin: { axis: 'horizontal', direction: 1, distance: 280, spread: 100 },
  spouse: { axis: 'horizontal', direction: 1, distance: 204, spread: 70 },
  in_law: { axis: 'horizontal', direction: 1, distance: 240, spread: 90 },
  aunt_uncle: { axis: 'horizontal', direction: 1, distance: 280, spread: 100 },
  niece_nephew: { axis: 'horizontal', direction: 1, distance: 280, spread: 100 },
}

export const formatDate = (value?: string | null) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString()
}

export const normalizeBirthDate = (value: string) => {
  const trimmed = value.trim()
  if (!trimmed) return null
  const isoMatch = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
  if (isoMatch) return trimmed
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toISOString().slice(0, 10)
}

export const getLayoutSpec = (relationKey: string) => {
  return relationLayoutSpecs[relationKey] ?? defaultLayoutSpec
}

export const getRelationOffset = (relationKey: string, index: number, count: number) => {
  const spec = getLayoutSpec(relationKey)
  const safeCount = Math.max(count, 1)
  const safeIndex = Math.max(index, 0)

  if (spec.axis === 'vertical') {
    const middle = (safeCount - 1) / 2
    return {
      x: (safeIndex - middle) * spec.spread,
      y: spec.direction * spec.distance,
    }
  }

  const side = safeIndex % 2 === 0 ? 1 : -1
  const tier = Math.floor(safeIndex / 2) + 1
  const x = side * spec.distance * tier
  const y = spec.spread * (tier - 1) * side
  return {
    x: x === 0 ? 0 : x,
    y: y === 0 ? 0 : y,
  }
}

export const applyRowSpacing = (
  positions: Map<string, { x: number; y: number }>,
  spacingX: number,
  spacingY: number,
) => {
  const rows = new Map<number, Array<{ id: string; x: number; y: number }>>()
  positions.forEach((pos, id) => {
    const row = Math.round(pos.y / spacingY)
    if (!rows.has(row)) rows.set(row, [])
    rows.get(row)?.push({ id, x: pos.x, y: pos.y })
  })

  rows.forEach((items) => {
    items.sort((a, b) => a.x - b.x)
    let lastX: number | null = null
    items.forEach((item) => {
      if (lastX !== null && item.x - lastX < spacingX) {
        item.x += spacingX - (item.x - lastX)
      }
      lastX = item.x
      positions.set(item.id, { x: item.x, y: item.y })
    })
  })
}

export const getInitials = (value: string) => {
  const parts = value
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const second = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? '' : ''
  return `${first}${second}`.toUpperCase()
}
