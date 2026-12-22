import type { ReactNode } from "react";

/**
 * Reemplaza a un enlace cuya función quedó fuera del alcance actual (ver
 * docs/V3-PROXIMAS-TAREAS.md). Se ve igual que el enlace original, pero no
 * navega. Sin hooks: sirve en Server y Client Components.
 */
export function EnlaceInactivo({
  className = "",
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      role="link"
      aria-disabled="true"
      title="Próximamente"
      className={`${className} cursor-not-allowed opacity-60`}
    >
      {children}
    </span>
  );
}
