/**
 * Carbulis mark: a "C" whose opening faces forward, holding a fuel drop.
 * The arc takes the brand green, the drop follows the text colour so the mark
 * stays readable on any surface. Drawn in one stroke weight so it holds at 16 px.
 */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden fill="none">
      <path d="M22.4 8.3A10 10 0 1 0 22.4 23.7" stroke="var(--color-brand)" strokeWidth="5" strokeLinecap="round" />
      <path d="M17 9.5c0 0 4.8 5 4.8 8.6a4.8 4.8 0 0 1-9.6 0C12.2 14.5 17 9.5 17 9.5Z" fill="currentColor" />
    </svg>
  )
}
