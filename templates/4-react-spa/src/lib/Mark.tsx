const rays = Array.from({ length: 12 }, (_, i) => i * 30);

/** The logo. Replace the drawing, keep the class. */
export const Mark = () => (
  <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
    {rays.map((angle) => (
      <path key={angle} d="M22 0h8l-5 18h-4z" transform={`rotate(${angle} 24 24)`} />
    ))}
  </svg>
);
