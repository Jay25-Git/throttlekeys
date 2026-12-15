import { useCallback, useEffect, useRef, useState } from 'react'
import '../styles/playbutton.css'

// The button becomes the car: press it, it morphs, the car boosts off the
// edge of the screen, then it reappears and settles back into being a
// button. Timings and the car itself are a saved reference piece, ported in
// rather than rebuilt - only the travel distance and the button's own size
// were adapted, to fit inline in a menu rather than a dedicated 1280-wide
// stage.
//
// The real action fires once the car is gone, not once the whole cycle has
// finished settling back to idle - nobody asked to watch a button pop back
// into place before the race they pressed Play for actually starts.
const SEQUENCE = [
  { at: 0, phase: 'morph' },
  { at: 700, phase: 'boost' },
  { at: 1750, phase: 'gone', fire: true },
  { at: 2500, phase: 'return' },
  { at: 3050, phase: 'idle' },
]

const CAR_SVG = `<path class="flame" d="M28 47 L-24 50 L-6 52 L-32 55 L28 56 Z" fill="#FFB347"></path><path class="flame" d="M28 49 L-8 52 L28 54 Z" fill="#FFF1C2"></path><path d="M22 26 L42 48" stroke="#211C1A" stroke-width="3.5" stroke-linecap="round"></path><path d="M7 6 L19 6 L27 42 L15 42 Z" fill="#2B2522"></path><path d="M9 13 L27 23" stroke="#141110" stroke-width="5.5" stroke-linecap="round"></path><path d="M6 5 L22 13" stroke="#141110" stroke-width="3.5" stroke-linecap="round"></path><path d="M7 4.5 L22 12" stroke="#EE6B2F" stroke-width="1.2" stroke-linecap="round"></path><path d="M17 36 L32 40" stroke="#141110" stroke-width="3" stroke-linecap="round"></path><path d="M28 59 L244 59 L248 63 L32 63 Z" fill="#211C1A"></path><path d="M72 50 L56 60 M76 56 L58 63" stroke="#4A423E" stroke-width="2" stroke-linecap="round"></path><path d="M30 59 L30 47 L50 40 L84 31 Q90 21 102 19 L112 20 L118 30 L144 33 L162 37 L238 49 Q248 51 248 57 L248 59 Z" fill="#EE6B2F"></path><path d="M105 21 L110 21 L111 25 L106 25 Z" fill="#211C1A"></path><path d="M62 52 Q70 42 96 40 L148 40 Q156 42 156 47 L156 54 L66 56 Z" fill="#C24E1A"></path><path d="M150 41 L156 42 L156 50 L150 50 Z" fill="#211C1A"></path><path d="M164 45 L236 51" stroke="#FFB089" stroke-width="2" stroke-linecap="round"></path><path d="M116 30 L146 33 L144 36 L118 35 Z" fill="#211C1A"></path><circle cx="127" cy="28" r="7" fill="#F5F1EE"></circle><path d="M127 24 L134 25 Q134 29 132 31 L127 30 Z" fill="#211C1A"></path><path d="M112 31 Q128 14 148 34" fill="none" stroke="#211C1A" stroke-width="3" stroke-linecap="round"></path><path d="M150 34 L155 31" stroke="#211C1A" stroke-width="1.5"></path><rect x="153" y="28" width="7" height="3.5" rx="1" fill="#211C1A"></rect><path d="M178 46 L208 58 M180 54 L208 64" stroke="#4A423E" stroke-width="2" stroke-linecap="round"></path><g class="wheel"><circle cx="56" cy="61" r="17" fill="#141110"></circle><circle cx="56" cy="61" r="12.5" fill="none" stroke="#2E2826" stroke-width="2"></circle><circle cx="56" cy="61" r="9" fill="#3A3330"></circle><g class="spokes"><rect x="54.5" y="53" width="3" height="16" fill="#8A817C"></rect><rect x="48" y="59.5" width="16" height="3" fill="#8A817C"></rect></g><circle cx="56" cy="61" r="2.5" fill="#EE6B2F"></circle></g><g class="wheel"><circle cx="208" cy="62" r="16" fill="#141110"></circle><circle cx="208" cy="62" r="11.5" fill="none" stroke="#2E2826" stroke-width="2"></circle><circle cx="208" cy="62" r="8.5" fill="#3A3330"></circle><g class="spokes"><rect x="206.5" y="54.5" width="3" height="15" fill="#8A817C"></rect><rect x="200.5" y="60.5" width="15" height="3" fill="#8A817C"></rect></g><circle cx="208" cy="62" r="2.5" fill="#EE6B2F"></circle></g><path d="M228 67 L257 65" stroke="#211C1A" stroke-width="4" stroke-linecap="round"></path><path d="M231 62.5 L255 59.5" stroke="#211C1A" stroke-width="2.5" stroke-linecap="round"></path><path d="M253 55 L258 55 L259 68 L253 68 Z" fill="#2B2522"></path>`

export default function PlayButton({ label, onPlay, className = '' }) {
  const [phase, setPhase] = useState('idle')
  const timers = useRef([])
  const fired = useRef(false)

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const go = useCallback(() => {
    if (phase !== 'idle') return
    fired.current = false
    timers.current = SEQUENCE.map(({ at, phase: next, fire }) =>
      setTimeout(() => {
        setPhase(next)
        if (fire && !fired.current) {
          fired.current = true
          onPlay()
        }
      }, at),
    )
  }, [phase, onPlay])

  return (
    <div className={`playbtn-stage playbtn-is-${phase} ${className}`}>
      <div className="playbtn-ground" aria-hidden="true" />
      <div className="playbtn-puffs" aria-hidden="true">
        <span className="playbtn-puff" style={{ left: 0, top: 0, animationDelay: '0.15s' }} />
        <span className="playbtn-puff" style={{ left: 14, top: 6, animationDelay: '0.22s' }} />
        <span className="playbtn-puff" style={{ left: -6, top: 10, animationDelay: '0.3s' }} />
      </div>
      <div className="playbtn-car-move" aria-hidden="true">
        <span className="playbtn-streak" style={{ top: 22, animationDelay: '0.2s' }} />
        <span className="playbtn-streak" style={{ top: 38, animationDelay: '0.26s' }} />
        <span className="playbtn-streak" style={{ top: 52, animationDelay: '0.23s' }} />
        <span className="playbtn-streak" style={{ top: 66, animationDelay: '0.3s' }} />
        <svg
          className="playbtn-car"
          viewBox="0 0 260 80"
          width="260"
          height="80"
          dangerouslySetInnerHTML={{ __html: CAR_SVG }}
        />
      </div>
      <button type="button" className="playbtn" onClick={go}>
        <span className="playbtn__label">{label}</span>
      </button>
    </div>
  )
}
