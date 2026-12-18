"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const CADA_MS = 60_000;

/** Vuelve a pedir los datos de la página cada minuto y al volver a la pestaña, para que un pedido nuevo aparezca solo. */
export default function ActualizarSolo() {
  const router = useRouter();
  useEffect(() => {
    const actualizar = () => document.visibilityState === "visible" && router.refresh();
    const reloj = setInterval(actualizar, CADA_MS);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [router]);
  return null;
}
