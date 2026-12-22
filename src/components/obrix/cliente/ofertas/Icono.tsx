const TRAZOS = {
  buscar: "M21 21l-4.35-4.35M11 18a7 7 0 100-14 7 7 0 000 14z",
  cerrar: "M6 6l12 12M18 6L6 18",
  tilde: "M5 12.5l4.5 4.5L19 7.5",
  izquierda: "M15 19l-7-7 7-7",
  derecha: "M9 5l7 7-7 7",
  filtros: "M4 7h16M7 12h10M10 17h4",
  lugar: "M12 21s7-5.5 7-11a7 7 0 10-14 0c0 5.5 7 11 7 11zM12 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  telefono: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A15 15 0 014 5a1 1 0 011-1z",
} as const;

export function Icono({ nombre, className = "h-4 w-4" }: { nombre: keyof typeof TRAZOS; className?: string }) {
  return (
    <svg className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={TRAZOS[nombre]} />
    </svg>
  );
}
