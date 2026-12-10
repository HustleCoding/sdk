import { describe, expect, it } from 'vitest'
import { applyMergeFields, applyMergeFieldsToSteps, buildMergeAttrs, escapeHtml } from '../../src/core/merge-fields'
import type { Step } from '../../src/core/types'

function stepOf<T extends Step['type']>(steps: Step[], type: T): Extract<Step, { type: T }> {
  const step = steps.find((candidate) => candidate.type === type)
  if (!step) throw new Error(`Expected ${type} step`)
  return step as Extract<Step, { type: T }>
}

describe('escapeHtml', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;')
  })
})

describe('applyMergeFields', () => {
  it('substitutes fields with values from attrs', () => {
    const result = applyMergeFields('Hi {{CUSTOMER_NAME.FIRST|there}}, welcome back!', {
      'CUSTOMER_NAME.FIRST': 'Jane',
    })
    expect(result).toBe('Hi Jane, welcome back!')
  })

  it('falls back to the pipe segment when the field is missing', () => {
    const result = applyMergeFields('Hi {{CUSTOMER_NAME.FIRST|there}}', {})
    expect(result).toBe('Hi there')
  })

  it('falls back to empty string when no fallback is provided', () => {
    const result = applyMergeFields('Hi {{CUSTOMER_NAME.FIRST|}}', {})
    expect(result).toBe('Hi ')
  })

  it('substitutes the {{…}} template inside a <merge-field> wrapper', () => {
    // The wrapper tag stays — browsers render unknown tags as their children,
    // so the visible output is just the substituted name.
    const input = `<p><merge-field id="CUSTOMER_NAME.FIRST" fallback="">{{CUSTOMER_NAME.FIRST|}}</merge-field>, welcome!</p>`
    const result = applyMergeFields(input, { 'CUSTOMER_NAME.FIRST': 'Jane' })
    expect(result).toContain('>Jane</merge-field>')
    expect(result).not.toContain('{{CUSTOMER_NAME.FIRST')
  })

  it('is a no-op when the string has no merge fields', () => {
    const input = 'Just some text'
    expect(applyMergeFields(input, { FOO: 'bar' })).toBe(input)
  })

  it('handles multiple merge fields in one string', () => {
    const result = applyMergeFields('{{A|-}} and {{B|-}}', { A: 'one', B: 'two' })
    expect(result).toBe('one and two')
  })

  it('escapes resolved values only when requested, preserving authored fallbacks', () => {
    expect(
      applyMergeFields(
        '{{A|<b>fallback</b>}} {{MISSING|<b>hi</b>}}',
        { A: '<img src=x onerror=alert(1)>' },
        {
          escapeValues: true,
        },
      ),
    ).toBe('&lt;img src=x onerror=alert(1)&gt; <b>hi</b>')
  })

  it('ignores inherited object keys and uses the fallback', () => {
    expect(applyMergeFields('{{constructor|friend}}', {}, { escapeValues: true })).toBe('friend')
  })
})

describe('buildMergeAttrs', () => {
  it('returns an empty map when customer is null', () => {
    expect(buildMergeAttrs(null)).toEqual({})
  })

  it('derives name variants from first + last name', () => {
    const attrs = buildMergeAttrs({
      id: 'cus_1',
      name: 'Jane',
      lastName: 'Smith',
    })
    expect(attrs.CUSTOMER_NAME).toBe('Jane Smith')
    expect(attrs['CUSTOMER_NAME.FIRST']).toBe('Jane')
    expect(attrs['CUSTOMER_NAME.LAST']).toBe('Smith')
  })

  it('omits LAST when only first name is provided', () => {
    const attrs = buildMergeAttrs({ id: 'cus_1', name: 'Cher' })
    expect(attrs.CUSTOMER_NAME).toBe('Cher')
    expect(attrs['CUSTOMER_NAME.FIRST']).toBe('Cher')
    expect(attrs['CUSTOMER_NAME.LAST']).toBeUndefined()
  })

  it('includes email and metadata', () => {
    const attrs = buildMergeAttrs({
      id: 'cus_1',
      email: 'jane@acme.com',
      metadata: { PLAN: 'pro', TEAM_SIZE: 12 },
    })
    expect(attrs.CUSTOMER_EMAIL).toBe('jane@acme.com')
    expect(attrs.PLAN).toBe('pro')
    expect(attrs.TEAM_SIZE).toBe('12')
  })

  it('layers customerAttributes over metadata, winning key conflicts', () => {
    const attrs = buildMergeAttrs(
      { id: 'cus_1', metadata: { PLAN: 'pro', TEAM_SIZE: 12 } },
      { PLAN: 'enterprise', videosCreated: 28 },
    )
    expect(attrs.PLAN).toBe('enterprise')
    expect(attrs.TEAM_SIZE).toBe('12')
    expect(attrs.videosCreated).toBe('28')
  })

  it('resolves customerAttributes without a customer', () => {
    const attrs = buildMergeAttrs(null, { PLAN: 'pro' })
    expect(attrs.PLAN).toBe('pro')
  })
})

describe('applyMergeFieldsToSteps', () => {
  const customer = { id: 'cus_1', name: 'Jane', lastName: 'Smith', email: 'jane@acme.com' }

  it('substitutes placeholders in step title and description', () => {
    const steps: Step[] = [
      { type: 'feedback', title: 'Hi {{CUSTOMER_NAME.FIRST|there}}', description: '<p>Email: {{CUSTOMER_EMAIL|}}</p>' },
    ]
    const [out] = applyMergeFieldsToSteps(steps, customer)
    const feedback = stepOf([out], 'feedback')
    expect(feedback.title).toBe('Hi Jane')
    expect(feedback.description).toBe('<p>Email: jane@acme.com</p>')
  })

  it('substitutes placeholders in offer copy', () => {
    const steps: Step[] = [
      {
        type: 'offer',
        offer: {
          type: 'contact',
          copy: {
            headline: 'Get in touch!',
            body: '{{CUSTOMER_NAME.FIRST|}}, our support channel is ready',
            cta: 'Contact',
            declineCta: 'No thanks',
          },
        },
      },
    ]
    const [out] = applyMergeFieldsToSteps(steps, customer)
    const offerStep = stepOf([out], 'offer')
    // The fixture provides copy inline, so this is the decision-shape branch.
    const offer = offerStep.offer
    if (!offer || !('copy' in offer)) throw new Error('Expected offer with copy')
    expect(offer.copy.body).toBe('Jane, our support channel is ready')
    expect(offer.copy.headline).toBe('Get in touch!')
  })

  it('substitutes placeholders in survey reason labels', () => {
    const steps: Step[] = [
      { type: 'survey', reasons: [{ id: 'r1', label: 'Hi {{CUSTOMER_NAME.FIRST|}}, why leave?' }] },
    ]
    const [out] = applyMergeFieldsToSteps(steps, customer)
    const survey = stepOf([out], 'survey')
    expect(survey.reasons[0].label).toBe('Hi Jane, why leave?')
  })

  it('falls back to placeholder fallback when customer is null', () => {
    const steps: Step[] = [{ type: 'feedback', title: 'Hi {{CUSTOMER_NAME.FIRST|there}}' }]
    const [out] = applyMergeFieldsToSteps(steps, null)
    expect(stepOf([out], 'feedback').title).toBe('Hi there')
  })

  it('leaves strings without placeholders untouched', () => {
    const steps: Step[] = [{ type: 'confirm', title: 'Confirm cancellation' }]
    const [out] = applyMergeFieldsToSteps(steps, customer)
    const confirm = stepOf([out], 'confirm')
    expect(confirm.title).toBe('Confirm cancellation')
  })

  it('passes SuccessStep through unchanged', () => {
    const steps: Step[] = [{ type: 'success', savedTitle: 'Welcome {{CUSTOMER_NAME.FIRST|}}!' }]
    const [out] = applyMergeFieldsToSteps(steps, customer)
    // SuccessStep titles aren't merge-substituted today (rendered via outcome
    // branching at render time). Verify the helper is a no-op for this type.
    expect(stepOf([out], 'success').savedTitle).toBe('Welcome {{CUSTOMER_NAME.FIRST|}}!')
  })

  it('escapes customer values in HTML fields but preserves plain-text fields', () => {
    const unsafeName = '<img src=x onerror=alert(1)>'
    const steps: Step[] = [
      {
        type: 'survey',
        title: '{{CUSTOMER_NAME.FIRST|}}',
        description: 'Hi {{CUSTOMER_NAME.FIRST|<b>fallback</b>}} {{META|}} {{ATTRIBUTE|}}',
        reasons: [{ id: 'r1', label: '{{CUSTOMER_NAME.FIRST|}}' }],
      },
      {
        type: 'offer',
        description: '{{CUSTOMER_NAME.FIRST|}}',
        offer: {
          type: 'contact',
          copy: {
            headline: '{{CUSTOMER_NAME.FIRST|}}',
            body: '<p>{{CUSTOMER_NAME.FIRST|}}</p>',
            cta: '{{CUSTOMER_NAME.FIRST|}}',
            declineCta: '{{CUSTOMER_NAME.FIRST|}}',
          },
        },
      },
      {
        type: 'feedback',
        description: '{{CUSTOMER_NAME.FIRST|}}',
        placeholder: '{{CUSTOMER_NAME.FIRST|}}',
      },
      { type: 'confirm', description: '{{CUSTOMER_NAME.FIRST|}}' },
      { type: 'custom-step', description: '{{CUSTOMER_NAME.FIRST|}}' },
    ]
    const [surveyStep, offerStep, feedbackStep, confirmStep, custom] = applyMergeFieldsToSteps(
      steps,
      { id: 'cus_1', name: unsafeName, metadata: { META: '<b>metadata</b>' } },
      { ATTRIBUTE: '<u>attributes</u>' },
    )

    const survey = stepOf([surveyStep], 'survey')
    const offerStepMerged = stepOf([offerStep], 'offer')
    const feedback = stepOf([feedbackStep], 'feedback')
    const confirm = stepOf([confirmStep], 'confirm')
    const escapedName = '&lt;img src=x onerror=alert(1)&gt;'
    expect(survey.description).toBe(`Hi ${escapedName} &lt;b&gt;metadata&lt;/b&gt; &lt;u&gt;attributes&lt;/u&gt;`)
    expect(survey.title).toBe(unsafeName)
    expect(survey.reasons[0].label).toBe(unsafeName)

    const offer = offerStepMerged.offer
    if (!offer || !('copy' in offer)) throw new Error('Expected offer with copy')
    expect(offerStepMerged.description).toBe(escapedName)
    expect(offer.copy.body).toBe(`<p>${escapedName}</p>`)
    expect(offer.copy.headline).toBe(unsafeName)
    expect(offer.copy.cta).toBe(unsafeName)
    expect(offer.copy.declineCta).toBe(unsafeName)

    expect(feedback.description).toBe(escapedName)
    expect(feedback.placeholder).toBe(unsafeName)
    expect(confirm.description).toBe(escapedName)
    expect((custom as { description?: string }).description).toBe(escapedName)
  })
})
