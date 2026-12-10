import { createHmac, randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Churnkey } from '../src/index'

const apiKey = randomBytes(32).toString('hex')

interface DecodedToken {
  a: string
  c: string
  s?: string
  h: string
  m: string
  t: number
  g?: string
}

function decode(token: string): DecodedToken {
  return JSON.parse(Buffer.from(token.slice(3), 'base64url').toString()) as DecodedToken
}

function expectedSignature(payload: DecodedToken): string {
  const canonical = JSON.stringify(['ck_token_v1', payload.a, payload.c, payload.s ?? null, payload.m, payload.t])
  return createHmac('sha256', apiKey).update(canonical).digest('hex')
}

function client() {
  return new Churnkey({ appId: 'app_A', apiKey })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-02T03:04:05.000Z'))
})

afterEach(() => vi.useRealTimers())

describe('createToken', () => {
  it('keeps h as the HMAC of customerId for backward compatibility', () => {
    const payload = decode(client().createToken({ customerId: 'cus_123' }))
    const expected = createHmac('sha256', apiKey).update('cus_123').digest('hex')

    expect(payload.h).toBe(expected)
  })

  it('signs all canonical fields when a subscription is present', () => {
    const payload = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_A', mode: 'test' }))

    expect(payload.g).toBe(expectedSignature(payload))
  })

  it('signs a null subscription slot when no subscription is present', () => {
    const payload = decode(client().createToken({ customerId: 'cus_123', mode: 'test' }))

    expect(payload.s).toBeUndefined()
    expect(payload.g).toBe(expectedSignature(payload))
  })

  it('detects changes to subscription, mode, issued-at, or app ID without changing h', () => {
    const payload = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_A' }))
    const tamperedPayloads = [
      { ...payload, s: 'sub_B' },
      { ...payload, m: 'test' },
      { ...payload, t: payload.t + 1 },
      { ...payload, a: 'app_B' },
    ]

    for (const tampered of tamperedPayloads) {
      expect(tampered.h).toBe(payload.h)
      expect(expectedSignature(tampered)).not.toBe(payload.g)
    }
  })

  it('uses a signature distinct from h and changes it when the subscription changes', () => {
    const first = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_A' }))
    const second = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_B' }))

    expect(first.g).not.toBe(first.h)
    expect(first.g).not.toBe(second.g)
  })
})
