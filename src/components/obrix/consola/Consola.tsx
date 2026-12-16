"use client";

import { useEffect, useRef } from "react";
import { Alert } from "antd";
import { obrixLecturaApi } from "@/lib/api/obrixLecturaClient";
import { useConsulta } from "../useConsulta";
import { montarConsola } from "./montarConsola";

/** El asistente de Obrix: chat con la IA + lista de compra por local, armado con el catálogo revisado. */
export default function Consola() {
  const { datos: catalogo, cargando, error } = useConsulta(() => obrixLecturaApi.obtenerCatalogoConsola(), []);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!catalogo || !raiz.current) return;
    return montarConsola(raiz.current, catalogo);
  }, [catalogo]);

  if (error) return <Alert type="error" showIcon message="No se pudo cargar el catálogo para el asistente." description={error} />;
  return (
    <>
      {cargando && !catalogo && <p className="obx-sec" style={{ padding: 16 }}>Cargando el asistente…</p>}
      <div ref={raiz} />
    </>
  );
}
