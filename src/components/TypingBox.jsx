import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { correctPrefixLength } from '../engine/useRaceEngine.js'
import '../styles/typing.css'

// Keys that would move the caret away from the end of the input and desync it
// from what we render. Backspace is deliberately not in this list.
const BLOCKED_KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
])

export default function TypingBox({ target, typed, onType, active }) {
  const inputRef = useRef(null)
  const caretRef = useRef(null)
  const scrollerRef = useRef(null)
  const [focused, setFocused] = useState(true)

  useEffect(() => {
    if (active) inputRef.current?.focus()
  }, [active])

  // Keep the line being typed vertically centred so the eye never chases text.
  useLayoutEffect(() => {
    const caret = caretRef.current
    const scroller = scrollerRef.current
    if (!caret || !scroller) return
    const offset =
      caret.offsetTop - scroller.clientHeight / 2 + caret.offsetHeight / 2
    scroller.scrollTop = Math.max(0, offset)
  }, [typed])

  const onKeyDown = (e) => {
    if (BLOCKED_KEYS.has(e.key)) e.preventDefault()
    if ((e.ctrlKey || e.metaKey) && ['a', 'v', 'x', 'z'].includes(e.key.toLowerCase())) {
      e.preventDefault()
    }
  }

  const cursor = typed.length
  const correctUpTo = correctPrefixLength(typed, target)

  return (
    <div
      className={`typing ${focused ? '' : 'typing--blurred'}`}
      onClick={() => inputRef.current?.focus()}
    >
      <div className="typing__scroller" ref={scrollerRef}>
        <p className="typing__passage">
          {splitWords(target).map((word) => (
            <span className="typing__word" key={word.start}>
              {word.chars.map((char, i) => {
                const index = word.start + i
                const isCaret = index === cursor
                let state = 'pending'
                if (index < cursor) {
                  state = index < correctUpTo ? 'ok' : 'bad'
                }
                return (
                  <span
                    key={index}
                    ref={isCaret ? caretRef : null}
                    className={`ch ch--${state} ${isCaret ? 'ch--caret' : ''}`}
                  >
                    {char === ' ' ? ' ' : char}
                  </span>
                )
              })}
            </span>
          ))}
          {cursor >= target.length && (
            <span className="ch ch--caret ch--pending" ref={caretRef}>
              {' '}
            </span>
          )}
        </p>
      </div>

      <input
        ref={inputRef}
        className="typing__input"
        value={typed}
        disabled={!active}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={onKeyDown}
        onPaste={(e) => e.preventDefault()}
        onDrop={(e) => e.preventDefault()}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck="false"
        aria-label="Type the passage here"
      />

      {!focused && active && (
        <div className="typing__refocus">Click to keep typing — the clock is still running</div>
      )}
    </div>
  )
}

// Group characters into words (trailing space included) so a word never breaks
// across a line mid-way through.
function splitWords(target) {
  const words = []
  let chars = []
  let start = 0
  for (let i = 0; i < target.length; i++) {
    chars.push(target[i])
    if (target[i] === ' ') {
      words.push({ start, chars })
      chars = []
      start = i + 1
    }
  }
  if (chars.length) words.push({ start, chars })
  return words
}
