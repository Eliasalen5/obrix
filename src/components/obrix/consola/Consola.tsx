"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { request } from "@/lib/api/httpClient";
import type { ProyectoInput } from "@/lib/validators/proyecto";
import { Alert } from "antd";
import type { CatalogoConsola } from "@/lib/obrix/dominio/consola";
import { useZona } from "@/components/cuenta/useZona";
import { htmlInicial, montarConsola, queEspera, renovarCatalogo, repintarConsola, type ConsolaMontada, type CuentaConsola } from "./montarConsola";
import "./consola.css";

/** Solo los clientes con sesión tienen historial. */
async function guardarProyecto(proyecto: ProyectoInput): Promise<boolean> {
  const r = await request("/api/v1/proyectos", { method: "POST", body: JSON.stringify(proyecto) });
  return r.ok;
}

/** El chat sin empezar. Siempre el mismo objeto: si cambiara, React volvería a escribir el contenido encima del chat. */
const INICIAL = { __html: htmlInicial() };

/**
 * El asistente de Obrix: chat con la IA + lista de compra por local, armado con el catálogo revisado.
 * `plena`: ocupa todo el alto disponible (vista de proyectos); sin eso va dentro de una tarjeta (portada). El diseño es el mismo.
 * El chat ya viene en la página: la sesión y el catálogo se cargan por detrás (ver `queEspera`).
 * Antes de recomendar pide registrarse (sin sesión) o confirmar con la zona del perfil (con sesión).
 */
export default function Consola({ plena = false }: { plena?: boolean }) {
  const [catalogo, setCatalogo] = useState<CatalogoConsola | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [faltaCatalogo, setFaltaCatalogo] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const montada = useRef<ConsolaMontada | null>(null);
  const router = useRouter();
  const { data: sesion, status } = useSession();
  const user = sesion?.user as { id?: string; role?: string } | undefined;
  const usuario = user?.id ?? null;
  const esCliente = user?.role === "CLIENTE";
  const sesionLista = status !== "loading";
  const { zona, lista, logueado, cambiar } = useZona();

  useEffect(() => {
    let vigente = true;
    renovarCatalogo().then(
      (c) => vigente && setCatalogo(c),
      (e: { message: string }) => vigente && setError(e.message),
    );
    return () => {
      vigente = false;
    };
  }, []);

  // La Consola lee la cuenta en cada repintado: si cambia la sesión o la zona, solo se repinta.
  const cuenta = useRef<CuentaConsola>({ lista: false, logueado: false, usuario: null, zona: null, cambiarZona: cambiar, navegar: () => {} });
  useLayoutEffect(() => {
    const alGuardar = async (proyecto: ProyectoInput) => {
      const ok = await guardarProyecto(proyecto);
      if (ok) router.refresh(); // el historial del panel lo muestra enseguida
      return ok;
    };
    cuenta.current = { lista, logueado, usuario, zona, cambiarZona: cambiar, navegar: (url) => router.push(url), alGuardar: esCliente ? alGuardar : undefined };
    repintarConsola();
  }, [lista, logueado, usuario, esCliente, zona, cambiar, router]);

  // Se monta una sola vez, apenas se puede mostrar el chat; solo se vuelve a montar si pasa a ser otra persona.
  useLayoutEffect(() => {
    if (!raiz.current || montada.current?.adoptar(usuario)) return;
    montada.current?.desmontar();
    montada.current = null;
    const espera = queEspera(usuario, sesionLista, !!catalogo);
    setFaltaCatalogo(espera === "catalogo");
    if (espera) {
      raiz.current.classList.add("esperando");
      raiz.current.classList.remove("vacia");
      return;
    }
    montada.current = montarConsola(raiz.current, catalogo, { cuenta: () => cuenta.current });
  }, [catalogo, sesionLista, usuario]);

  useLayoutEffect(
    () => () => {
      montada.current?.desmontar();
      montada.current = null;
    },
    [],
  );

  return (
    <>
      {faltaCatalogo && error && <Alert type="error" showIcon message="No se pudo cargar tu recomendación." description={error} />}
      <div ref={raiz} className={`consola vacia${plena ? " plena" : ""}`} dangerouslySetInnerHTML={INICIAL} />
    </>
  );
}
