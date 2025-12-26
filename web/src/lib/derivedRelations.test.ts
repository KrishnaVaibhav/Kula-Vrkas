import { describe, expect, it } from 'vitest'
import { deriveRelationKeyMap } from './derivedRelations'

describe('deriveRelationKeyMap', () => {
  it('labels root, parent, child, and spouse', () => {
    const nodes = [
      { id: 'root', relationKey: 'root' },
      { id: 'parent', relationKey: 'parent', relatedToId: 'root' },
      { id: 'child', relationKey: 'child', relatedToId: 'root' },
      { id: 'spouse', relationKey: 'spouse', relatedToId: 'root' },
    ]
    const spouseRelations = [{ person_id: 'root', related_person_id: 'spouse' }]

    const derived = deriveRelationKeyMap(nodes, spouseRelations, 'root')

    expect(derived.get('root')).toBe('root')
    expect(derived.get('parent')).toBe('parent')
    expect(derived.get('child')).toBe('child')
    expect(derived.get('spouse')).toBe('spouse')
  })

  it('labels siblings via a shared parent', () => {
    const nodes = [
      { id: 'root', relationKey: 'root' },
      { id: 'parent', relationKey: 'parent', relatedToId: 'root' },
      { id: 'sibling', relationKey: 'child', relatedToId: 'parent' },
    ]
    const derived = deriveRelationKeyMap(nodes, [], 'root')

    expect(derived.get('sibling')).toBe('sibling')
  })

  it('labels ancestor and descendant depths', () => {
    const nodes = [
      { id: 'root', relationKey: 'root' },
      { id: 'parent', relationKey: 'parent', relatedToId: 'root' },
      { id: 'grandparent', relationKey: 'parent', relatedToId: 'parent' },
      { id: 'great', relationKey: 'parent', relatedToId: 'grandparent' },
      { id: 'child', relationKey: 'child', relatedToId: 'root' },
      { id: 'grandchild', relationKey: 'child', relatedToId: 'child' },
      { id: 'greatgrandchild', relationKey: 'child', relatedToId: 'grandchild' },
    ]
    const derived = deriveRelationKeyMap(nodes, [], 'root')

    expect(derived.get('grandparent')).toBe('grandparent')
    expect(derived.get('great')).toBe('ancestor')
    expect(derived.get('grandchild')).toBe('grandchild')
    expect(derived.get('greatgrandchild')).toBe('descendant')
  })

  it('labels cousin and in-law relationships', () => {
    const nodes = [
      { id: 'root', relationKey: 'root' },
      { id: 'parent', relationKey: 'parent', relatedToId: 'root' },
      { id: 'grandparent', relationKey: 'parent', relatedToId: 'parent' },
      { id: 'aunt', relationKey: 'child', relatedToId: 'grandparent' },
      { id: 'cousin', relationKey: 'child', relatedToId: 'aunt' },
      { id: 'sibling', relationKey: 'child', relatedToId: 'parent' },
      { id: 'sibling-spouse', relationKey: 'spouse', relatedToId: 'sibling' },
    ]
    const spouseRelations = [{ person_id: 'sibling', related_person_id: 'sibling-spouse' }]

    const derived = deriveRelationKeyMap(nodes, spouseRelations, 'root')

    expect(derived.get('cousin')).toBe('cousin')
    expect(derived.get('sibling-spouse')).toBe('in_law')
  })
})
