"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useTransition, type ComponentProps } from "react";

interface Navegacion {
  ir: (href: string) => void;
  cargando: boolean;
}

const Ctx = createContext<Navegacion>({ ir: () => undefined, cargando: false });
export const useNavegacion = () => useContext(Ctx);

/** Cambiar un filtro deja los resultados anteriores a la vista, atenuados, hasta que llegan los nuevos. */
export function NavegacionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const ir = useCallback((href: string) => iniciar(() => router.push(href, { scroll: false })), [router]);
  const valor = useMemo(() => ({ ir, cargando }), [ir, cargando]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/** Enlace a otra vista de la pantalla. Es un enlace de verdad: se puede abrir en otra pestaña o copiar. */
export function EnlaceVista({ href, onClick, ...props }: ComponentProps<typeof Link> & { href: string }) {
  const { ir } = useNavegacion();
  return (
    <Link
      {...props}
      href={href}
      prefetch={false}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        ir(href);
      }}
    />
  );
}
