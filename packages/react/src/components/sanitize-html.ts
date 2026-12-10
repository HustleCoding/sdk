import type { Config } from 'dompurify'
import DOMPurify, { type DOMPurify as DOMPurifyInstance } from 'dompurify'
import { hasAllowedProtocol } from '../core/utils'

const FORBIDDEN_TAGS = ['style', 'form', 'input', 'button', 'textarea', 'select', 'option']
const URL_ATTRIBUTES = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'poster', 'cite', 'background'])
const VIDEO_HOSTS = new Set([
  'www.youtube.com',
  'youtube.com',
  'www.youtube-nocookie.com',
  'youtube-nocookie.com',
  'player.vimeo.com',
  'fast.wistia.net',
  'fast.wistia.com',
  'players.brightcove.net',
])

const CONFIG: Config = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: FORBIDDEN_TAGS,
  FORBID_ATTR: ['srcdoc'],
  ADD_TAGS: ['iframe', 'merge-field'],
  ADD_ATTR: ['target', 'allowfullscreen', 'frameborder'],
}

let purifier: DOMPurifyInstance | undefined

function getPurifier(): DOMPurifyInstance {
  if (!purifier) {
    purifier = DOMPurify(window)
    purifier.addHook('afterSanitizeAttributes', (element) => {
      removeUnsafeUrlAttributes(element)
      enforceBlankTargetRel(element)
      setIframePermissions(element)
    })
    purifier.addHook('uponSanitizeElement', (node, data) => {
      if (data.tagName === 'iframe' && !isAllowedIframe(node)) {
        node.parentNode?.removeChild(node)
      }
    })
  }
  return purifier
}

function removeUnsafeUrlAttributes(element: Element): void {
  for (const attribute of [...element.attributes]) {
    const name = attribute.name.toLowerCase()
    if (
      name === 'srcset' ||
      (URL_ATTRIBUTES.has(name) && !hasAllowedProtocol(attribute.value, ['http:', 'https:', 'mailto:', 'tel:']))
    ) {
      element.removeAttribute(attribute.name)
    }
  }
}

function enforceBlankTargetRel(element: Element): void {
  if (!element.hasAttribute('target')) return
  if (element.getAttribute('target') !== '_blank') {
    element.removeAttribute('target')
  } else {
    element.setAttribute('rel', 'noopener noreferrer')
  }
}

function setIframePermissions(element: Element): void {
  if (element.localName === 'iframe' && isAllowedIframe(element)) {
    element.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture')
  }
}

function isAllowedIframe(node: Node): boolean {
  const source = (node as Element).getAttribute('src')
  if (!source) return false

  try {
    const parsed = new URL(source)
    return parsed.protocol === 'https:' && VIDEO_HOSTS.has(parsed.hostname)
  } catch {
    return false
  }
}

export function sanitizeHtml(html: string): string {
  if (typeof window === 'undefined') return ''

  const instance = getPurifier()
  if (!instance.isSupported) return ''

  return instance.sanitize(html, CONFIG)
}
