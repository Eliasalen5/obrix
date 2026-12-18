"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ConfigProvider, Drawer } from "antd";
import { armarUrl, conCambios, paginasVisibles, rutaDeCategoria, VISTA_INICIAL, type Vista } from "@/lib/ofertas/url";
import { ORDENES, type Orden } from "@/lib/obrix/dominio/busqueda";
import { COLORES_OBRIX } from "@/lib/ui/temaObrix";
import type { DatosOfertas } from "@/lib/obrix/servidor/ofertas";
import { EnlaceVista, NavegacionProvider, useNavegacion } from "./navegacion";
import FilaComercios from "./FilaComercios";
import Filtros from "./Filtros";
import Tarjeta, { BarraComparador, pesos } from "./Tarjeta";
import { Icono } from "./Icono";

const ETIQUETA_ORDEN: Record<Orden, string> = {
  relevancia: "Más relevantes",
  precio: "Menor precio",
  precio_unidad: "Menor precio por unidad",
  locales: "En más comercios",
};

/** Cada filtro aplicado, con la dirección que lo quita. */
function filtrosAplicados({ vista, indice, facetas }: DatosOfertas): Array<{ clave: string; etiqueta: string; href: string }> {
  const sin = (cambios: Partial<Vista>) => conCambios(vista, cambios, indice);
  const aplicados: Array<{ clave: string; etiqueta: string; href: string }> = [];
  if (vista.texto) aplicados.push({ clave: "q", etiqueta: `«${vista.texto}»`, href: sin({ texto: "" }) });
  const categoria = rutaDeCategoria(indice, vista.categoriaId).at(-1);
  if (categoria) aplicados.push({ clave: "cat", etiqueta: categoria.nombre, href: sin({ categoriaId: null, atributos: {} }) });
  for (const id of vista.localIds) {
    aplicados.push({ clave: `l${id}`, etiqueta: indice.locales.find((l) => l.id === id)!.nombre, href: sin({ localIds: vista.localIds.filter((x) => x !== id) }) });
  }
  for (const id of vista.marcaIds) {
    aplicados.push({ clave: `m${id}`, etiqueta: indice.marcas.find((m) => m.id === id)!.nombre, href: sin({ marcaIds: vista.marcaIds.filter((x) => x !== id) }) });
  }
  const { precioMin: min, precioMax: max } = vista;
  if (min !== null || max !== null) {
    const etiqueta = min === null ? `Hasta ${pesos(max!)}` : max === null ? `Desde ${pesos(min)}` : `${pesos(min)} a ${pesos(max)}`;
    aplicados.push({ clave: "precio", etiqueta, href: sin({ precioMin: null, precioMax: null }) });
  }
  for (const [clave, valores] of Object.entries(vista.atributos)) {
    const faceta = facetas.atributos.find((a) => a.clave === clave);
    for (const valor of valores) {
      const etiqueta = faceta?.valores.find((v) => v.valor === valor)?.etiqueta ?? valor;
      aplicados.push({
        clave: `${clave}:${valor}`,
        etiqueta: `${faceta?.nombre ?? clave}: ${etiqueta}`,
        href: sin({ atributos: { ...vista.atributos, [clave]: valores.filter((v) => v !== valor) } }),
      });
    }
  }
  return aplicados;
}

function Buscador({ datos }: { datos: DatosOfertas }) {
  const { vista, indice } = datos;
  const { ir } = useNavegacion();
  const comercio = vista.localIds.length === 1 ? indice.locales.find((l) => l.id === vista.localIds[0])!.nombre : null;
  const buscar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const texto = String(new FormData(e.currentTarget).get("q") ?? "").trim().slice(0, 200);
    // Una búsqueda nueva arranca sin los filtros de la anterior, pero sigue en los comercios elegidos
    ir(armarUrl({ ...VISTA_INICIAL, texto, localIds: vista.localIds, orden: vista.orden }, indice));
  };
  return (
    <form role="search" key={vista.texto} onSubmit={buscar} className="flex gap-2 rounded-2xl border border-neutral-200 bg-white p-3">
      <label htmlFor="buscar-ofertas" className="sr-only">Buscar productos</label>
      <div className="relative min-w-0 flex-1">
        <Icono nombre="buscar" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-neutral-500" />
        <input
          id="buscar-ofertas"
          name="q"
          type="search"
          defaultValue={vista.texto}
          placeholder={comercio ? `Buscar en ${comercio}` : "¿Qué estás buscando? Ej.: látex blanco 20 litros"}
          className="w-full rounded-lg border border-neutral-300 bg-white py-3 pl-10 pr-3 text-base text-obrix-black placeholder:text-neutral-500"
        />
      </div>
      <button type="submit" className="cursor-pointer rounded-lg bg-obrix-orange px-5 font-semibold text-obrix-black hover:bg-[#e85c00] sm:px-8">
        Buscar
      </button>
    </form>
  );
}

function Paginas({ datos }: { datos: DatosOfertas }) {
  const { vista, indice, paginas } = datos;
  if (paginas <= 1) return null;
  const a = (pagina: number) => armarUrl({ ...vista, pagina }, indice);
  const base = "flex h-10 min-w-10 items-center justify-center gap-1 rounded-lg px-3 text-sm";
  const normal = `${base} border border-neutral-300 bg-white text-obrix-black hover:border-obrix-black`;
  return (
    <nav aria-label="Páginas de resultados" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {vista.pagina > 1 && (
        <EnlaceVista href={a(vista.pagina - 1)} rel="prev" className={normal}>
          <Icono nombre="izquierda" /> Anterior
        </EnlaceVista>
      )}
      {paginasVisibles(vista.pagina, paginas).map((n, i) =>
        n === null ? (
          <span key={`s${i}`} aria-hidden="true" className="px-1 text-neutral-600">…</span>
        ) : n === vista.pagina ? (
          <span key={n} aria-current="page" className={`${base} bg-obrix-orange font-bold text-obrix-black`}>{n}</span>
        ) : (
          <EnlaceVista key={n} href={a(n)} aria-label={`Página ${n}`} className={normal}>{n}</EnlaceVista>
        ),
      )}
      {vista.pagina < paginas && (
        <EnlaceVista href={a(vista.pagina + 1)} rel="next" className={normal}>
          Siguiente <Icono nombre="derecha" />
        </EnlaceVista>
      )}
    </nav>
  );
}

function Pantalla({ datos }: { datos: DatosOfertas }) {
  const { vista, indice, productos, total, paginas } = datos;
  const { ir, cargando } = useNavegacion();
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const resultados = useRef<HTMLDivElement>(null);
  const direccion = armarUrl(vista, indice);
  const anterior = useRef(direccion);

  // Al cambiar de página o de filtro desde abajo, vuelve al principio de los resultados
  useEffect(() => {
    if (anterior.current === direccion) return;
    anterior.current = direccion;
    if (!filtrosAbiertos && (resultados.current?.getBoundingClientRect().top ?? 0) < 0) resultados.current?.scrollIntoView();
  }, [direccion, filtrosAbiertos]);

  const aplicados = filtrosAplicados(datos);
  const limpiar = armarUrl({ ...VISTA_INICIAL, orden: vista.orden }, indice);
  const categoria = rutaDeCategoria(indice, vista.categoriaId).at(-1)?.nombre;
  const titulo = vista.texto ? `Resultados para «${vista.texto}»` : (categoria ?? "Todos los productos");
  const cantidad = `${total} ${total === 1 ? "producto" : "productos"}`;

  return (
    <div className="space-y-4">
      <FilaComercios datos={datos} />
      <Buscador datos={datos} />

      <div ref={resultados} className="scroll-mt-20 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <aside aria-label="Filtros" className="hidden rounded-2xl border border-neutral-200 bg-white p-4 lg:block">
          <Filtros datos={datos} />
        </aside>

        <section aria-labelledby="titulo-resultados" aria-busy={cargando}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="titulo-resultados" className="text-xl font-bold text-obrix-black">{titulo}</h2>
              <p aria-live="polite" className="text-sm text-neutral-600">
                {cargando ? "Buscando…" : paginas > 1 ? `${cantidad} · Página ${vista.pagina} de ${paginas}` : cantidad}
              </p>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={() => setFiltrosAbiertos(true)}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-obrix-black sm:flex-none lg:hidden"
              >
                <Icono nombre="filtros" /> Filtros{aplicados.length > 0 && ` (${aplicados.length})`}
              </button>
              <label htmlFor="orden-ofertas" className="sr-only text-sm text-neutral-600 sm:not-sr-only">Ordenar por</label>
              <select
                id="orden-ofertas"
                value={vista.orden}
                onChange={(e) => ir(conCambios(vista, { orden: e.target.value as Orden }, indice))}
                className="min-w-0 flex-1 cursor-pointer rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-obrix-black sm:flex-none"
              >
                {ORDENES.map((o) => (
                  <option key={o} value={o}>{ETIQUETA_ORDEN[o]}</option>
                ))}
              </select>
            </div>
          </div>

          {aplicados.length > 0 && (
            <ul aria-label="Filtros aplicados" className="mt-3 flex flex-wrap items-center gap-2">
              {aplicados.map((f) => (
                <li key={f.clave}>
                  <EnlaceVista href={f.href} aria-label={`Quitar ${f.etiqueta}`} className="flex items-center gap-1.5 rounded-full bg-obrix-black py-1.5 pl-3 pr-2.5 text-sm text-white hover:bg-neutral-700">
                    {f.etiqueta}
                    <Icono nombre="cerrar" className="h-3.5 w-3.5 text-obrix-orange" />
                  </EnlaceVista>
                </li>
              ))}
              {aplicados.length > 1 && (
                <li>
                  <EnlaceVista href={limpiar} className="px-1 text-sm font-medium text-obrix-black underline">Quitar todos</EnlaceVista>
                </li>
              )}
            </ul>
          )}

          <div className={`mt-4 transition-opacity ${cargando ? "opacity-50" : ""}`}>
            {datos.tambienBuscado && <p className="mb-3 text-sm text-neutral-700">También buscamos «{datos.tambienBuscado}».</p>}
            {productos.length ? (
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {productos.map((p) => (
                  <li key={p.id}><Tarjeta p={p} /></li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-12 text-center">
                <p className="text-lg font-semibold text-obrix-black">No encontramos productos con esta búsqueda</p>
                <p className="mt-1 text-sm text-neutral-600">Probá con otras palabras o quitá algún filtro.</p>
                <EnlaceVista href={limpiar} className="mt-5 inline-block rounded-lg bg-obrix-orange px-5 py-2.5 font-semibold text-obrix-black hover:bg-[#e85c00]">
                  Ver todos los productos
                </EnlaceVista>
              </div>
            )}
            <Paginas datos={datos} />
          </div>
        </section>
      </div>
      <BarraComparador />

      {/* El panel se dibuja fuera de la página y Ant Design le pondría los enlaces en naranja: cuestan de leer */}
      <ConfigProvider theme={{ token: { colorLink: COLORES_OBRIX.negro, colorLinkHover: COLORES_OBRIX.negro, colorLinkActive: COLORES_OBRIX.negro } }}>
      <Drawer
        title="Filtros"
        placement="left"
        width="min(22rem, 100vw)"
        open={filtrosAbiertos}
        onClose={() => setFiltrosAbiertos(false)}
        footer={
          <button type="button" onClick={() => setFiltrosAbiertos(false)} className="w-full cursor-pointer rounded-lg bg-obrix-orange py-3 font-semibold text-obrix-black">
            {cargando ? "Buscando…" : `Ver ${cantidad}`}
          </button>
        }
      >
        <Filtros datos={datos} />
      </Drawer>
      </ConfigProvider>
    </div>
  );
}

export default function ComerciosYOfertas({ datos }: { datos: DatosOfertas }) {
  return (
    <NavegacionProvider>
      <Pantalla datos={datos} />
    </NavegacionProvider>
  );
}
