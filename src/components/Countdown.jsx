export default function Countdown({ value }) {
  if (value == null) return null
  return (
    <div className="countdown" role="status" aria-live="assertive">
      <span key={value} className="countdown__value">
        {value}
      </span>
    </div>
  )
}
