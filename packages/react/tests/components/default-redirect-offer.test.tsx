import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DefaultRedirectOffer } from '../../src/components/steps/offer/default-redirect-offer'

const offer = {
  type: 'redirect' as const,
  label: 'Upgrade',
  copy: {
    headline: 'Upgrade',
    body: '',
    cta: 'Upgrade',
    declineCta: 'No thanks',
  },
}

const props = {
  title: 'Upgrade',
  customer: null,
  subscriptions: [],
  offer,
  onAccept: async () => {},
  onDecline: vi.fn(),
  isProcessing: false,
}

describe('DefaultRedirectOffer', () => {
  it('omits unsafe redirect links but keeps the decline button', () => {
    const { container } = render(<DefaultRedirectOffer {...props} offer={{ ...offer, url: 'javascript:alert(1)' }} />)

    expect(container.querySelector('.ck-redirect-link')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'No thanks' })).toBeInTheDocument()
  })

  it('renders safe HTTPS redirect links', () => {
    const { container } = render(
      <DefaultRedirectOffer {...props} offer={{ ...offer, url: 'https://example.com/upgrade' }} />,
    )

    expect(container.querySelector('.ck-redirect-link')).toHaveAttribute('href', 'https://example.com/upgrade')
  })
})
