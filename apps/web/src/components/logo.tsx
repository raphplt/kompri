/** Kompri mark: a speech bubble (the oral) holding a check (proof). */
export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="kompri-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d5cf2" />
          <stop offset="1" stopColor="#4330c4" />
        </linearGradient>
      </defs>
      <path
        d="M8 4h24a6 6 0 0 1 6 6v15a6 6 0 0 1-6 6H19l-8 6v-6H8a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6z"
        fill="url(#kompri-mark)"
      />
      <path
        d="M12.5 17.5l4.5 4.5 10-10"
        fill="none"
        stroke="#fff"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="31" cy="9" r="3" fill="#fbbf24" />
    </svg>
  );
}
