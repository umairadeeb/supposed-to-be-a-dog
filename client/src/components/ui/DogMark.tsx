/** The mascot: a dog, more or less. Drawn for this project. */
export function DogMark(): React.JSX.Element {
  return (
    <svg className="dog-mark" viewBox="0 0 128 128" aria-hidden="true" focusable="false">
      <path d="M26 44c-8 4-12 22-4 36 6 6 16 2 18-8l2-26c-4-6-12-6-16-2z" fill="#b8860b" />
      <path d="M102 44c8 4 12 22 4 36-6 6-16 2-18-8l-2-26c4-6 12-6 16-2z" fill="#b8860b" />
      <ellipse cx="64" cy="68" rx="32" ry="30" fill="#ffd23f" />
      <ellipse cx="64" cy="82" rx="16" ry="12" fill="#fff8e7" />
      <ellipse cx="64" cy="76" rx="6" ry="4.5" fill="#241058" />
      <circle cx="51" cy="60" r="4.5" fill="#241058" />
      <circle cx="77" cy="60" r="4.5" fill="#241058" />
      <path d="M56 88q8 6 16 0" fill="none" stroke="#241058" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
