// Local preferences: the car, the graphics, the music, the time of day - all
// of it yours alone, remembered between visits on this machine.
//
// Not a cookie, and nothing is sent anywhere: this is the same localStorage
// the cookie-consent choice itself already uses, under its own key. The
// privacy policy's "we set no cookies of our own" stays true.

const KEY = 'throttlekeys.prefs'

// Storage can throw outright in private mode or when the browser blocks it,
// so every access is guarded. A failure just means nothing is remembered.
export function loadPrefs() {
  try {
    const raw = window.localStorage.getItem(KEY)
    const value = raw ? JSON.parse(raw) : null
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export function savePrefs(prefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* ignore - the choice simply will not persist */
  }
}
