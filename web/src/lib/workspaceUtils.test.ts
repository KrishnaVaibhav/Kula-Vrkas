import { describe, expect, it } from 'vitest'
import {
  applyRowSpacing,
  formatDate,
  getInitials,
  getLayoutSpec,
  getRelationOffset,
  normalizeBirthDate,
} from './workspaceUtils'

describe('normalizeBirthDate', () => {
  it('returns null for empty input', () => {
    expect(normalizeBirthDate('')).toBeNull()
    expect(normalizeBirthDate('   ')).toBeNull()
  })

  it('keeps ISO dates unchanged', () => {
    expect(normalizeBirthDate('1999-12-31')).toBe('1999-12-31')
  })

  it('normalizes valid date strings to ISO', () => {
    expect(normalizeBirthDate('2000-01-03T12:00:00Z')).toBe('2000-01-03')
  })

  it('returns null for invalid dates', () => {
    expect(normalizeBirthDate('not-a-date')).toBeNull()
  })
})

describe('formatDate', () => {
  it('returns empty string for missing values', () => {
    expect(formatDate()).toBe('')
    expect(formatDate(null)).toBe('')
  })

  it('returns the input when date is invalid', () => {
    expect(formatDate('not-a-date')).toBe('not-a-date')
  })

  it('formats valid dates', () => {
    const output = formatDate('2024-01-02')
    expect(output).not.toBe('')
  })
})

describe('getInitials', () => {
  it('uses first and last name initials', () => {
    expect(getInitials('Ada Lovelace')).toBe('AL')
    expect(getInitials('Jean Luc Picard')).toBe('JP')
  })

  it('falls back to a single initial for one name', () => {
    expect(getInitials('Prince')).toBe('P')
  })
})

describe('getLayoutSpec', () => {
  it('returns the expected axis for known relations', () => {
    expect(getLayoutSpec('parent').axis).toBe('vertical')
    expect(getLayoutSpec('sibling').axis).toBe('horizontal')
  })
})

describe('getRelationOffset', () => {
  it('places vertical relations above or below the anchor', () => {
    expect(getRelationOffset('parent', 0, 1)).toEqual({ x: 0, y: -220 })
    expect(getRelationOffset('child', 0, 1)).toEqual({ x: 0, y: 220 })
  })

  it('spreads horizontal relations to either side', () => {
    expect(getRelationOffset('sibling', 0, 1)).toEqual({ x: 260, y: 0 })
    expect(getRelationOffset('sibling', 1, 1)).toEqual({ x: -260, y: 0 })
    expect(getRelationOffset('sibling', 2, 1)).toEqual({ x: 520, y: 90 })
  })
})

describe('applyRowSpacing', () => {
  it('pushes nodes apart within the same row', () => {
    const positions = new Map<string, { x: number; y: number }>([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 50, y: 0 }],
    ])

    applyRowSpacing(positions, 100, 100)

    expect(positions.get('a')).toEqual({ x: 0, y: 0 })
    expect(positions.get('b')).toEqual({ x: 100, y: 0 })
  })

  it('leaves nodes unchanged when spacing is sufficient', () => {
    const positions = new Map<string, { x: number; y: number }>([
      ['a', { x: 0, y: 0 }],
      ['b', { x: 150, y: 0 }],
    ])

    applyRowSpacing(positions, 100, 100)

    expect(positions.get('b')).toEqual({ x: 150, y: 0 })
  })
})
