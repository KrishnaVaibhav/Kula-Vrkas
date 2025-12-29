import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts'
import {
  canonicalRelationshipTypes,
  isCanonicalRelationshipType,
} from '../supabase/functions/_shared/relationshipTypes.ts'

Deno.test('isCanonicalRelationshipType returns true for canonical keys', () => {
  canonicalRelationshipTypes.forEach((key) => {
    assert(isCanonicalRelationshipType(key))
  })
})

Deno.test('isCanonicalRelationshipType rejects non-canonical keys', () => {
  assertEquals(isCanonicalRelationshipType('sibling'), false)
  assertEquals(isCanonicalRelationshipType('grandparent'), false)
  assertEquals(isCanonicalRelationshipType(''), false)
})
