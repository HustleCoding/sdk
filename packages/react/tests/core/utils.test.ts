import { describe, expect, it } from 'vitest'
import { isSafeUrl } from '../../src/core'

describe('isSafeUrl', () => {
  it.each([
    'https://example.com',
    'http://example.com',
    '/upgrade',
    'upgrade',
    '//example.com/upgrade',
  ])('allows safe URL %s', (url) => {
    expect(isSafeUrl(url)).toBe(true)
  })

  it.each([
    null,
    undefined,
    123,
    '',
    '   ',
    'javascript:alert(1)',
    ' JaVaScRiPt:',
    'java\tscript:alert(1)',
    'data:text/html,alert(1)',
    'vbscript:alert(1)',
    'mailto:user@example.com',
  ])('rejects unsafe URL %s', (url) => {
    expect(isSafeUrl(url)).toBe(false)
  })
})
