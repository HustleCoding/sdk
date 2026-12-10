import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RichText } from '../../src/components/rich-text'

const stylesheet = readFileSync(resolve(process.cwd(), 'src/styles/cancel-flow.css'), 'utf8')

describe('RichText', () => {
  let style: HTMLStyleElement

  beforeAll(() => {
    style = document.createElement('style')
    style.textContent = stylesheet
    document.head.append(style)
  })

  afterAll(() => style.remove())

  it('marks authored HTML as rich text while preserving consumer classes', () => {
    render(<RichText as="div" html="<p>Copy</p>" className="merchant-copy" />)

    const copy = screen.getByText('Copy').parentElement
    expect(copy).toHaveClass('ck-rich-text', 'merchant-copy')
  })

  it('restores semantic formatting inside the scoped reset', () => {
    const { container } = render(
      <div className="ck-cancel-flow">
        <RichText
          as="div"
          html={`
            <ul>
              <li><p><em>Italic copy</em></p></li>
              <li><p><strong>Bold copy</strong></p></li>
            </ul>
            <p><a href="https://example.com">Linked copy</a></p>
          `}
        />
      </div>,
    )

    const italic = screen.getByText('Italic copy')
    const bold = screen.getByText('Bold copy')
    const link = screen.getByRole('link', { name: 'Linked copy' })
    const list = container.querySelector('ul')!
    const listItems = container.querySelectorAll('li')

    expect(getComputedStyle(italic).fontStyle).toBe('italic')
    expect(getComputedStyle(bold).fontWeight).toBe('700')
    expect(getComputedStyle(list).listStyleType).toBe('disc')
    expect(getComputedStyle(list).paddingInlineStart).toBe('1.1em')
    expect(getComputedStyle(list).marginTop).toBe('0px')
    expect(getComputedStyle(listItems[1]).marginTop).toBe('0px')
    expect(getComputedStyle(link).fontWeight).toBe('600')
    expect(getComputedStyle(link).textDecoration).toContain('underline')
  })

  it('removes event handlers from images', () => {
    const { container } = render(<RichText html="<img src=x onerror=alert(1)>" />)

    expect(container.querySelector('img')).not.toHaveAttribute('onerror')
  })

  it('removes unsafe links, scripts, and data URLs', () => {
    const { container } = render(
      <RichText html='<script>alert(1)</script><a href="javascript:alert(1)">script link</a><a href="data:text/html,alert(1)">data link</a><img src="data:image/svg+xml,alert(1)" />' />,
    )

    expect(container.querySelector('script')).not.toBeInTheDocument()
    expect(screen.getByText('script link')).not.toHaveAttribute('href')
    expect(screen.getByText('data link')).not.toHaveAttribute('href')
    expect(container.querySelector('img')).not.toHaveAttribute('src')
  })

  it('adds noopener and noreferrer to blank-target links', () => {
    render(<RichText html='<a target="_blank" href="https://x.test">external</a>' />)

    expect(screen.getByRole('link', { name: 'external' })).toHaveAttribute('rel', 'noopener noreferrer')
  })

  it('removes non-blank link targets', () => {
    const { container } = render(
      <RichText html='<a target="_self" href="https://x.test">self</a><a target="_top" href="https://x.test">top</a>' />,
    )

    expect(screen.getByText('self')).not.toHaveAttribute('target')
    expect(screen.getByText('top')).not.toHaveAttribute('target')
    expect(container.querySelectorAll('a')).toHaveLength(2)
  })

  it('preserves safe data attributes without adding them to the allowlist', () => {
    const { container } = render(<RichText as="div" html='<p data-merchant-copy="yes">Merchant copy</p>' />)

    expect(container.querySelector('p')).toHaveAttribute('data-merchant-copy', 'yes')
  })

  it('allows supported video iframes and removes untrusted iframe hosts', () => {
    const { container } = render(
      <RichText html='<iframe src="https://www.youtube.com/embed/abc"></iframe><iframe src="https://evil.test/embed/abc"></iframe><iframe></iframe>' />,
    )

    const iframes = container.querySelectorAll('iframe')
    expect(iframes).toHaveLength(1)
    expect(iframes[0]).toHaveAttribute('src', 'https://www.youtube.com/embed/abc')
  })

  it('overwrites authored iframe permissions with the fixed allow value', () => {
    const { container } = render(
      <RichText html='<iframe src="https://www.youtube.com/embed/abc" allow="camera; microphone"></iframe>' />,
    )

    expect(container.querySelector('iframe')).toHaveAttribute(
      'allow',
      'autoplay; encrypted-media; fullscreen; picture-in-picture',
    )
  })

  it('preserves merge-field text and strips iframe srcdoc', () => {
    const { container } = render(
      <RichText html='<merge-field id="CUSTOMER_NAME" fallback="there">Customer name</merge-field><iframe src="https://youtube.com/embed/abc" srcdoc="&lt;script&gt;alert(1)&lt;/script&gt;"></iframe>' />,
    )

    expect(screen.getByText('Customer name')).toBeInTheDocument()
    expect(container.querySelector('iframe')).not.toHaveAttribute('srcdoc')
  })

  it('does not emit HTML while rendering on the server', () => {
    const html = renderToString(<RichText html="<img src=x onerror=alert(1)>" />)

    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<img')
  })
})
