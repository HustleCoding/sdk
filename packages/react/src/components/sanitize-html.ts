import DOMPurify, { type DOMPurify as DOMPurifyInstance } from 'dompurify'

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

const CONFIG = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: FORBIDDEN_TAGS,
  ADD_TAGS: ['iframe', 'merge-field'],
  ADD_ATTR: ['target', 'allowfullscreen', 'frameborder', 'data-youtube-video'],
}

let purifier: DOMPurifyInstance | undefined

function getPurifier(): DOMPurifyInstance {
  if (!purifier) {
    purifier = DOMPurify(window)
    purifier.addHook('afterSanitizeAttributes', (element) => {
      for (const attribute of [...element.attributes]) {
        const name = attribute.name.toLowerCase()
        if (name === 'srcset' || (URL_ATTRIBUTES.has(name) && !isSafeAttributeUrl(attribute.value))) {
          element.removeAttribute(attribute.name)
        }
      }

      if (element.hasAttribute('target')) {
        if (element.getAttribute('target') !== '_blank') {
          element.removeAttribute('target')
        } else {
          element.setAttribute('rel', 'noopener noreferrer')
        }
      }

      if (element.localName === 'iframe') {
        element.removeAttribute('srcdoc')
        const source = element.getAttribute('src')
        if (!source || !isAllowedIframeSource(source)) {
          element.remove()
        } else {
          element.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture')
        }
      }
    })
  }
  return purifier
}

function isSafeAttributeUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim(), 'https://ck-base.invalid')
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)
  } catch {
    return false
  }
}

function isAllowedIframeSource(value: string): boolean {
  try {
    const parsed = new URL(value)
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
