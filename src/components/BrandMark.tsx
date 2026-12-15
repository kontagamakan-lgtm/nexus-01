/**
 * Signe unique de la marque : le « N » de public/favicon.svg.
 * Le même dessin sert au logo de l'interface, au favicon et à build/icon.ico.
 */
export default function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2" y="2" width="60" height="60" rx="15" fill="#0a0f19" stroke="#1b2437" />
      <path
        d="M21 45V19l22 26V19"
        fill="none"
        stroke="#22d3ee"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
