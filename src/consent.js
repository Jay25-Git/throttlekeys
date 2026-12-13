// Cookie consent, and the gate it controls.
//
// The AdSense tag is no longer in index.html. Nothing from Google is fetched
// and no advertising cookie can be set until the visitor has actively agreed,
// which is the whole point of a consent gate: a banner that appears after the
// tracker has already loaded is decoration.

const KEY = 'throttlekeys.consent'
const AD_CLIENT = 'ca-pub-6919218048182008'

export const GRANTED = 'granted'
export const DENIED = 'denied'

// Storage can throw outright in private mode or when the browser blocks it,
// so every access is guarded. A failure just means we ask again next visit.
export function readConsent() {
  try {
    const value = window.localStorage.getItem(KEY)
    return value === GRANTED || value === DENIED ? value : null
  } catch {
    return null
  }
}

export function saveConsent(value) {
  try {
    window.localStorage.setItem(KEY, value)
  } catch {
    /* ignore - the choice simply will not persist */
  }
}

export function clearConsent() {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

let injected = false

export function loadAds() {
  if (injected || document.querySelector('script[data-ads]')) return
  injected = true
  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = 'anonymous'
  script.dataset.ads = 'true'
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`
  document.head.appendChild(script)
}
