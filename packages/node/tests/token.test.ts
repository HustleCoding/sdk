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

function expectedSignature(payload: DecodedToken, key = apiKey): string {
  const canonical = JSON.stringify(['ck_token_v1', payload.a, payload.c, payload.s ?? null, payload.m, payload.t])
  const signingKey = createHmac('sha256', key).update('churnkey-session-token-v1').digest()
  return createHmac('sha256', signingKey).update(canonical).digest('hex')
}

function client(key = apiKey) {
  return new Churnkey({ appId: 'app_A', apiKey: key })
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

  it('matches fixed signature vectors', () => {
    const vectorClient = client('sk_test_vector')
    const withSubscription = decode(
      vectorClient.createToken({ customerId: 'cus_123', subscriptionId: 'sub_A', mode: 'live' }),
    )
    const withoutSubscription = decode(vectorClient.createToken({ customerId: 'cus_123', mode: 'test' }))

    expect(withSubscription.t).toBe(1767323045000)
    expect(withSubscription.g).toBe('1a75adfb74426c778545ab70f29ba267481e5a5ee0f5b00889c4c51bafc0fd4d')
    expect(withoutSubscription.t).toBe(1767323045000)
    expect(withoutSubscription.g).toBe('d06e5a625d76617c10870267365aa5183d2e6e42a4c4aa04be7cb49e8ec2f317')
  })

  it('changes the MAC when subscription, mode, issued-at, or app ID changes', () => {
    const payload = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_A' }))
    const tamperedPayloads = [
      { ...payload, s: 'sub_B' },
      { ...payload, m: 'test' },
      { ...payload, t: payload.t + 1 },
      { ...payload, a: 'app_B' },
    ]

    expect(payload.g).toBe(expectedSignature(payload))
    for (const tampered of tamperedPayloads) {
      expect(expectedSignature(tampered)).not.toBe(payload.g)
    }
  })

  it('uses a separate MAC from h and changes it when the subscription changes', () => {
    const first = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_A' }))
    const second = decode(client().createToken({ customerId: 'cus_123', subscriptionId: 'sub_B' }))

    expect(first.g).not.toBe(first.h)
    expect(first.h).toBe(second.h)
    expect(first.g).not.toBe(second.g)
  })
})
