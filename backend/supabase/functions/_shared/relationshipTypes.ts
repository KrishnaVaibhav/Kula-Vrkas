export const canonicalRelationshipTypes = ['parent', 'child', 'spouse'] as const

export type CanonicalRelationshipType = (typeof canonicalRelationshipTypes)[number]

export const isCanonicalRelationshipType = (
  value: string,
): value is CanonicalRelationshipType => {
  return canonicalRelationshipTypes.includes(value as CanonicalRelationshipType)
}
