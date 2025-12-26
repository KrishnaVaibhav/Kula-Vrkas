export type CanonicalNode = {
  id: string
  relationKey: string
  relatedToId?: string
}

export type SpouseLink = {
  person_id: string
  related_person_id: string
}

type Step = 'U' | 'D' | 'S'

const stepPriority: Record<Step, number> = { U: 0, D: 1, S: 2 }

const deriveKeyFromPath = (path: Step[]) => {
  if (path.length === 0) return 'root'
  const sequence = path.join('')
  if (sequence === 'S') return 'spouse'
  if (sequence === 'U') return 'parent'
  if (sequence === 'D') return 'child'
  if (sequence.split('').every((step) => step === 'U')) {
    return path.length === 2 ? 'grandparent' : 'ancestor'
  }
  if (sequence.split('').every((step) => step === 'D')) {
    return path.length === 2 ? 'grandchild' : 'descendant'
  }
  if (sequence === 'UD') return 'sibling'
  if (sequence === 'UUD') return 'aunt_uncle'
  if (sequence === 'UDD') return 'niece_nephew'
  if (sequence === 'UUDD') return 'cousin'
  if (sequence.includes('S')) return 'in_law'
  return 'relative'
}

export const deriveRelationKeyMap = (
  nodes: CanonicalNode[],
  spouseRelations: SpouseLink[],
  rootId: string | null,
) => {
  if (!rootId) return new Map<string, string>()
  const adjacency = new Map<string, Array<{ id: string; step: Step }>>()
  const addEdge = (from: string, to: string, step: Step) => {
    if (!adjacency.has(from)) adjacency.set(from, [])
    adjacency.get(from)?.push({ id: to, step })
  }

  const addParentChildEdge = (parentId: string, childId: string) => {
    addEdge(parentId, childId, 'D')
    addEdge(childId, parentId, 'U')
  }

  nodes.forEach((node) => {
    if (!node.relatedToId) return
    if (node.relationKey === 'child') {
      addParentChildEdge(node.relatedToId, node.id)
    } else if (node.relationKey === 'parent') {
      addParentChildEdge(node.id, node.relatedToId)
    }
  })

  spouseRelations.forEach((relation) => {
    const leftId = relation.person_id
    const rightId = relation.related_person_id
    if (leftId === rightId) return
    addEdge(leftId, rightId, 'S')
    addEdge(rightId, leftId, 'S')
  })

  const paths = new Map<string, Step[]>()
  const queue: string[] = []
  paths.set(rootId, [])
  queue.push(rootId)

  while (queue.length) {
    const current = queue.shift()
    if (!current) continue
    const path = paths.get(current) ?? []
    const edges = adjacency.get(current) ?? []
    edges.sort((a, b) => stepPriority[a.step] - stepPriority[b.step])
    edges.forEach((edge) => {
      if (paths.has(edge.id)) return
      paths.set(edge.id, [...path, edge.step])
      queue.push(edge.id)
    })
  }

  const derived = new Map<string, string>()
  paths.forEach((path, nodeId) => {
    derived.set(nodeId, deriveKeyFromPath(path))
  })

  return derived
}
