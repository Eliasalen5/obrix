"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { armarUrl, RUTA_OFERTAS, VISTA_INICIAL } from "@/lib/ofertas/url";
import type { DetalleProducto } from "@/lib/obrix/servidor/ofertas";
import { fecha } from "../comunes";
import { Icono } from "./ofertas/Icono";
import Tarjeta, { AvisoStock, BarraComparador, BloquePrecio, BotonComparar, pesos } from "./ofertas/Tarjeta";

const PANEL = "rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6";
type OfertaLocal = DetalleProducto["ofertas"][number];

/** Dirección, zona y teléfono del comercio, con el enlace a todo lo que vende. */
function DatosLocal({ local, href }: { local: OfertaLocal["local"]; href: string }) {
  return (
    <div className="space-y-1 text-sm text-neutral-700">
      <p className="text-base font-semibold text-obrix-black">{local.nombre}</p>
      {(local.direccion || local.zona) && (
        <p className="flex items-start gap-1.5">
          <Icono nombre="lugar" className="mt-0.5 h-4 w-4 text-obrix-orange" />
          {[local.direccion, local.zona].filter(Boolean).join(" · ")}
        </p>
      )}
      {local.telefono && (
        <p>
          <a href={`tel:${local.telefono.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1.5 hover:underline">
            <Icono nombre="telefono" className="h-4 w-4 text-obrix-orange" />
            {local.telefono}
          </a>
        </p>
      )}
      <Link href={href} prefetch={false} className="inline-block font-medium text-obrix-black underline">
        Ver todo lo que vende
      </Link>
    </div>
  );
}

export default function Ficha({ p }: { p: DetalleProducto }) {
  const router = useRouter();
  const [mejor, ...otras] = p.ofertas;
  const linkLocal = (id: number) => armarUrl({ ...VISTA_INICIAL, localIds: [id] }, p.indice);
  const linkSubir = (categoriaId: number | null) => armarUrl({ ...VISTA_INICIAL, categoriaId }, p.indice);

  return (
    <div className="space-y-4">
      <nav aria-label="Ubicación en el catálogo" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-700">
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? router.back() : router.push(RUTA_OFERTAS))}
          className="flex cursor-pointer items-center gap-1 font-medium text-obrix-black hover:underline"
        >
          <Icono nombre="izquierda" /> Volver
        </button>
        <span aria-hidden="true" className="text-neutral-400">|</span>
        {p.ruta.map((c, i) => (
          <span key={c.id} className="flex items-center gap-2">
            {i > 0 && <Icono nombre="derecha" className="h-3 w-3 text-neutral-400" />}
            <Link href={linkSubir(c.id)} prefetch={false} className="hover:underline">{c.nombre}</Link>
          </span>
        ))}
      </nav>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr]">
        <section className={PANEL}>
          {p.marca && <p className="text-sm text-neutral-600">{p.marca}</p>}
          <h1 className="mt-1 text-2xl font-bold leading-tight text-obrix-black sm:text-3xl">{p.nombre}</h1>
          <p className="mt-2 text-neutral-700">{p.contenido}</p>
          {p.estado === "provisorio" && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Este producto lo cargó un comercio y todavía no verificamos sus datos. Confirmalos antes de comprar.
            </p>
          )}
        </section>

        <aside aria-label="Mejor precio" className={`${PANEL} border-t-4 border-t-obrix-orange lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1`}>
          {mejor ? (
            <>
              <p className="mb-1 text-sm font-medium text-neutral-700">{otras.length ? `El mejor precio entre ${p.ofertas.length} comercios` : "Precio"}</p>
              <BloquePrecio p={mejor} grande />
              <AvisoStock stock={mejor.stock} />
              <div className="my-4 border-t border-neutral-200 pt-4">
                <DatosLocal local={mejor.local} href={linkLocal(mejor.local.id)} />
              </div>
              <p className="text-sm text-neutral-600">Con IVA incluido. Precio actualizado el {fecha(mejor.actualizado)}.</p>
            </>
          ) : (
            <p className="text-neutral-700">Ningún comercio lo vende en este momento.</p>
          )}
          <BotonComparar id={p.id} className="mt-4" />
        </aside>

        <section className={PANEL}>
          <h2 className="text-lg font-semibold text-obrix-black">Características</h2>
          {p.caracteristicas.length || p.gtin ? (
            <dl className="mt-2 grid gap-x-8 sm:grid-cols-2">
              {[...p.caracteristicas, ...(p.gtin ? [{ nombre: "Código de barras", valor: p.gtin }] : [])].map((c) => (
                <div key={c.nombre} className="flex justify-between gap-4 border-b border-neutral-200 py-2 text-sm">
                  <dt className="text-neutral-600">{c.nombre}</dt>
                  <dd className="text-right font-medium text-obrix-black">{c.valor}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-neutral-600">El comercio no cargó características.</p>
          )}
        </section>
      </div>

      {otras.length > 0 && (
        <section className={PANEL}>
          <h2 className="text-lg font-semibold text-obrix-black">También lo venden</h2>
          <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {otras.map((o) => (
              <li key={o.id} className="flex flex-col rounded-xl border border-neutral-200 p-4">
                <BloquePrecio p={o} />
                <p className="mt-1 text-sm text-neutral-600">{o.precio > mejor.precio ? `${pesos(o.precio - mejor.precio)} más que el mejor precio` : "El mismo precio"}</p>
                <AvisoStock stock={o.stock} />
                <div className="mt-3 border-t border-neutral-200 pt-3">
                  <DatosLocal local={o.local} href={linkLocal(o.local.id)} />
                </div>
                <p className="mt-auto pt-3 text-sm text-neutral-600">
                  Publicado como «{o.publicadoComo}», {o.contenido}. Actualizado el {fecha(o.actualizado)}.
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.alternativas.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold text-obrix-black">Alternativas equivalentes</h2>
          <p className="text-sm text-neutral-600">Con las mismas características principales, de menor a mayor precio por unidad.</p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {p.alternativas.map((a) => (
              <li key={a.id}><Tarjeta p={a} /></li>
            ))}
          </ul>
        </section>
      )}
      <BarraComparador />
    </div>
  );
}
