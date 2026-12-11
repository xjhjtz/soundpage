interface BrandMarkProps {
  size?: number;
  className?: string;
}

/** A compact vector version of the SoundPage paper-and-wave mark. */
export function BrandMark({ size = 32, className }: BrandMarkProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <path
        d="M10 7.5h15.4L31 13.1V31a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2Z"
        fill="#F1E9D8"
      />
      <path d="M25.4 7.5 31 13.1h-4.1a1.5 1.5 0 0 1-1.5-1.5V7.5Z" fill="#D8CCB6" />
      <rect x="10" y="7.5" width="3" height="25.5" fill="#BE4A33" />
      <rect x="16.5" y="14.2" width="9.4" height="1.5" rx="0.75" fill="#262319" />
      <rect x="16.5" y="18.2" width="5.4" height="1.5" rx="0.75" fill="#262319" />
      <path
        d="M16.4 24.2v3.1M19 22.6v6.2M21.6 20.6v10.1M24.2 23.4v4.4M26.8 24.2v3.1"
        stroke="#262319"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="27.3" cy="30.2" r="1.7" fill="#BE4A33" />
    </svg>
  );
}
