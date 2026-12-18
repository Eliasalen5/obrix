"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { request } from "@/lib/api/httpClient";
import type { ProyectoInput } from "@/lib/validators/proyecto";
import { Alert } from "antd";
import { obrixLecturaApi } from "@/lib/api/obrixLecturaClient";
import { useConsulta } from "../useConsulta";
import { montarConsola } from "./montarConsola";
import "./consola.css";

/** Solo los clientes con sesión tienen historial. */
async function guardarProyecto(proyecto: ProyectoInput): Promise<boolean> {
  const r = await request("/api/v1/proyectos", { method: "POST", body: JSON.stringify(proyecto) });
  return r.ok;
}

/** El asistente de Obrix: chat con la IA + lista de compra por local, armado con el catálogo revisado. */
export default function Consola() {
  const { datos: catalogo, cargando, error } = useConsulta(() => obrixLecturaApi.obtenerCatalogoConsola(), []);
  const raiz = useRef<HTMLDivElement>(null);
  const esCliente = (useSession().data?.user as { role?: string } | undefined)?.role === "CLIENTE";

  useEffect(() => {
    if (!catalogo || !raiz.current) return;
    return montarConsola(raiz.current, catalogo, esCliente ? guardarProyecto : undefined);
  }, [catalogo, esCliente]);

  if (error) return <Alert type="error" showIcon message="No se pudo cargar el catálogo para el asistente." description={error} />;
  return (
    <>
      {cargando && !catalogo && (
        <div className="consola-esqueleto" role="status" aria-label="Cargando el asistente">
          <div className="e-bar" />
          <div className="e-msg" />
          <div className="e-msg b" />
          <div className="e-chips"><span /><span /><span /></div>
          <div className="e-pie" />
        </div>
      )}
      <div ref={raiz} />
    </>
  );
}
