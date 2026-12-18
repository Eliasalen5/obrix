"use client";

import Link from "next/link";
import { App } from "antd";
import { formatoPesos } from "@/lib/obrix/dominio/unidades";
import type { Precio, TarjetaProducto } from "@/lib/obrix/servidor/ofertas";
import { MAXIMO_COMPARADOR, useComparador } from "../../ComparadorProvider";
import { Icono } from "./Icono";

/** "$ 1.500,00" → "$ 1.500": los centavos se muestran solo cuando los hay. */
export const pesos = (valor: number) => formatoPesos(valor).replace(/,00$/, "");

export function BotonComparar({ id, className = "" }: { id: number; className?: string }) {
  const { ids, agregar, quitar } = useComparador();
  const { message } = App.useApp();
  const elegido = ids.includes(id);
  return (
    <button
      type="button"
      aria-pressed={elegido}
      onClick={() => {
        if (elegido) quitar(id);
        else if (!agregar(id)) message.warning(`Podés comparar hasta ${MAXIMO_COMPARADOR} productos.`);
      }}
      className={`flex cursor-pointer items-center gap-2 text-sm text-neutral-700 hover:text-obrix-black ${className}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 items-center justify-center rounded border ${elegido ? "border-obrix-orange bg-obrix-orange text-obrix-black" : "border-neutral-400 bg-white"}`}
      >
        {elegido && <Icono nombre="tilde" className="h-3 w-3" />}
      </span>
      Comparar
    </button>
  );
}

/** Precio grande, el anterior tachado si bajó, y el precio por unidad para comparar tamaños. */
export function BloquePrecio({ p, grande = false }: { p: Precio; grande?: boolean }) {
  return (
    <div>
      {p.precioAnterior !== null && (
        <p className="text-sm text-neutral-600">
          Antes <s>{pesos(p.precioAnterior)}</s>
        </p>
      )}
      <p className={`font-bold tabular-nums text-obrix-black ${grande ? "text-4xl" : "text-2xl"}`}>{pesos(p.precio)}</p>
      {p.porUnidad && <p className="mt-0.5 text-sm text-neutral-600">{p.porUnidad.replace(",00 /", " /")}</p>}
    </div>
  );
}

export const AvisoStock = ({ stock }: { stock: boolean | null }) =>
  stock === false ? <span className="inline-block rounded bg-red-50 px-1.5 py-0.5 text-xs font-medium text-red-700">Sin stock</span> : null;

export default function Tarjeta({ p }: { p: TarjetaProducto }) {
  return (
    <article className="relative flex h-full flex-col rounded-xl border border-neutral-200 bg-white p-4 transition-[border-color,box-shadow] hover:border-neutral-400 hover:shadow-md">
      <p className="text-sm text-neutral-600">{[p.marca, p.categoria].filter(Boolean).join(" · ")}</p>
      <h3 className="mt-1 text-base font-semibold leading-snug text-obrix-black">
        {/* El enlace cubre toda la tarjeta */}
        <Link href={`/producto/${p.id}`} prefetch={false} className="after:absolute after:inset-0 after:rounded-xl">
          {p.nombre}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-neutral-600">
        {p.contenido}
        {p.estado === "provisorio" && " · Datos sin verificar"}
      </p>

      <div className="mt-auto pt-4">
        <BloquePrecio p={p} />
        <div className="mt-3 flex items-start gap-2 border-t border-neutral-200 pt-3 text-sm">
          <Icono nombre="lugar" className="mt-0.5 h-4 w-4 text-obrix-orange" />
          <div className="min-w-0">
            <p className="font-medium text-obrix-black">{p.local.nombre}</p>
            <p className="text-neutral-600">
              {p.local.zona}
              {p.otrosLocales > 0 && ` · y en ${p.otrosLocales} ${p.otrosLocales === 1 ? "comercio" : "comercios"} más`}
            </p>
            <AvisoStock stock={p.stock} />
          </div>
        </div>
        <BotonComparar id={p.id} className="relative z-10 mt-3 w-fit py-1" />
      </div>
    </article>
  );
}

/** Aparece al elegir productos para comparar: lleva al comparador. */
export function BarraComparador() {
  const { ids, vaciar } = useComparador();
  if (!ids.length) return null;
  return (
    <div className="sticky bottom-20 z-30 mx-auto mt-6 flex w-fit max-w-full items-center gap-4 rounded-full bg-obrix-black py-2 pl-5 pr-2 text-sm text-white shadow-lg lg:bottom-6">
      <span>
        {ids.length} {ids.length === 1 ? "producto elegido" : "productos elegidos"}
      </span>
      <button type="button" onClick={vaciar} className="cursor-pointer text-neutral-300 underline hover:text-white">
        Quitar
      </button>
      <Link href="/comparar" className="rounded-full bg-obrix-orange px-4 py-1.5 font-semibold text-obrix-black hover:bg-[#e85c00]">
        Comparar
      </Link>
    </div>
  );
}
