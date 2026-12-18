"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { request } from "@/lib/api/httpClient";
import type { ProyectoInput } from "@/lib/validators/proyecto";
import { Alert } from "antd";
import { obrixLecturaApi } from "@/lib/api/obrixLecturaClient";
import { useZona } from "@/components/cuenta/useZona";
import { useConsulta } from "../useConsulta";
import { montarConsola, repintarConsola, type CuentaConsola } from "./montarConsola";
import "./consola.css";

/** Solo los clientes con sesión tienen historial. */
async function guardarProyecto(proyecto: ProyectoInput): Promise<boolean> {
  const r = await request("/api/v1/proyectos", { method: "POST", body: JSON.stringify(proyecto) });
  return r.ok;
}

/**
 * El asistente de Obrix: chat con la IA + lista de compra por local, armado con el catálogo revisado.
 * `plena`: ocupa todo el alto disponible (vista de proyectos); sin eso va dentro de una tarjeta (portada). El diseño es el mismo.
 * Antes de recomendar pide registrarse (sin sesión) o confirmar con la zona del perfil (con sesión).
 */
export default function Consola({ plena = false }: { plena?: boolean }) {
  const { datos: catalogo, cargando, error } = useConsulta(() => obrixLecturaApi.obtenerCatalogoConsola(), []);
  const raiz = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { data: sesion, status } = useSession();
  const user = sesion?.user as { id?: string; role?: string } | undefined;
  const usuario = user?.id ?? null;
  const esCliente = user?.role === "CLIENTE";
  const sesionLista = status !== "loading";
  const { zona, lista, logueado, cambiar } = useZona();

  // El chat es de quien tiene la sesión: se monta recién cuando se sabe quién es.
  // La Consola lee la cuenta en cada repintado: si cambia la sesión o la zona, solo se repinta.
  const cuenta = useRef<CuentaConsola>({ lista, logueado, usuario, zona, cambiarZona: cambiar, navegar: (url) => router.push(url) });
  useEffect(() => {
    cuenta.current = { lista, logueado, usuario, zona, cambiarZona: cambiar, navegar: (url) => router.push(url) };
    repintarConsola();
  }, [lista, logueado, usuario, zona, cambiar, router]);

  useEffect(() => {
    if (!catalogo || !sesionLista || !raiz.current) return;
    const guardar = async (proyecto: ProyectoInput) => {
      const ok = await guardarProyecto(proyecto);
      if (ok) router.refresh(); // el historial del panel lo muestra enseguida
      return ok;
    };
    return montarConsola(raiz.current, catalogo, { cuenta: () => cuenta.current, alGuardar: esCliente ? guardar : undefined });
  }, [catalogo, sesionLista, usuario, esCliente, router]);

  if (error) return <Alert type="error" showIcon message="No se pudo cargar el catálogo para el asistente." description={error} />;
  return (
    <>
      {((cargando && !catalogo) || !sesionLista) && (
        <div className={`consola-esqueleto${plena ? " plena" : ""}`} role="status" aria-label="Cargando el asistente">
          <div className="e-bar" />
          <div className="e-msg" />
          <div className="e-msg b" />
          <div className="e-chips"><span /><span /><span /></div>
          <div className="e-pie" />
        </div>
      )}
      <div ref={raiz} className={plena ? "plena" : undefined} />
    </>
  );
}
