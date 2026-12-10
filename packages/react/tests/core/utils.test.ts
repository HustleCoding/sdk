import { describe, expect, it } from 'vitest'
import { isSafeUrl } from '../../src/core'
import { hasAllowedProtocol } from '../../src/core/utils'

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

describe('hasAllowedProtocol', () => {
  it.each(['', '   '])('rejects empty URLs %j', (url) => {
    expect(hasAllowedProtocol(url, ['http:', 'https:'])).toBe(false)
  })

  it.each(['/upgrade', 'upgrade'])('allows relative URLs %s', (url) => {
    expect(hasAllowedProtocol(url, ['http:', 'https:'])).toBe(true)
  })

  it('allows mailto when it is listed', () => {
    expect(hasAllowedProtocol('mailto:user@example.com', ['mailto:'])).toBe(true)
  })

  it('rejects javascript URLs when they are not listed', () => {
    expect(hasAllowedProtocol('javascript:alert(1)', ['http:', 'https:', 'mailto:'])).toBe(false)
  })
})
