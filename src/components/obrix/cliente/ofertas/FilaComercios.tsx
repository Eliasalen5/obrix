"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { VISTA_INICIAL, armarUrl, slug } from "@/lib/ofertas/url";
import type { Comercio, DatosOfertas } from "@/lib/obrix/servidor/ofertas";
import { EnlaceVista } from "./navegacion";
import { Icono } from "./Icono";

/** Los locales todavía no cargan foto: se usa la del rubro de su nombre o, si no lo dice, la del que más publican. */
const FOTO_RUBRO: Record<string, string> = {
  "corralon-y-materiales": "/corralones.png",
  pintureria: "/pintura.jpg",
  ferreteria: "/ferreteria.jpg",
  "sanitarios-y-plomeria": "/sanitarios-plomeria.jpg",
  "ceramicas-y-revestimientos": "/ceramicos.jpg",
  electricidad: "/electricidad.webp",
  maderera: "/madera-carpinteria.jpg",
};

function fotoDe(c: Comercio): string {
  const palabras = slug(c.nombre).split("-");
  const porNombre = Object.keys(FOTO_RUBRO).find((rubro) => palabras.includes(rubro.split("-")[0]));
  return FOTO_RUBRO[porNombre ?? c.rubros[0]?.slug] ?? "/corralones.png";
}

function FichaComercio({ c }: { c: Comercio }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-neutral-800 px-4 py-3 text-sm text-neutral-200">
      <p className="text-base font-semibold text-white">{c.nombre}</p>
      <p className="flex items-center gap-1.5">
        <Icono nombre="lugar" className="h-4 w-4 text-obrix-orange" />
        {[c.direccion, c.zona].filter(Boolean).join(" · ")}
      </p>
      {c.telefono && (
        <a href={`tel:${c.telefono.replace(/[^\d+]/g, "")}`} className="flex items-center gap-1.5 hover:underline">
          <Icono nombre="telefono" className="h-4 w-4 text-obrix-orange" />
          {c.telefono}
        </a>
      )}
      <p>Vende {c.rubros.map((r) => r.nombre.toLowerCase()).join(", ")}</p>
    </div>
  );
}

export default function FilaComercios({ datos }: { datos: DatosOfertas }) {
  const { comercios, vista, indice } = datos;
  const fila = useRef<HTMLUListElement>(null);
  const elegidos = comercios.filter((c) => vista.localIds.includes(c.id));
  const primero = elegidos[0]?.id;

  // Quien entra por un enlace a un comercio tiene que verlo marcado, aunque esté al final de la fila
  useEffect(() => {
    const ul = fila.current;
    const li = ul?.querySelector<HTMLElement>("[data-elegido]");
    if (ul && li) ul.scrollTo({ left: li.offsetLeft - ul.offsetLeft - 16, behavior: "smooth" });
  }, [primero]);

  const mover = (sentido: 1 | -1) => fila.current?.scrollBy({ left: sentido * fila.current.clientWidth * 0.8, behavior: "smooth" });

  return (
    <section aria-labelledby="titulo-comercios" className="rounded-2xl bg-obrix-black p-4 text-white sm:p-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 id="titulo-comercios" className="text-2xl font-bold sm:text-3xl">Comercios y ofertas</h1>
          <p className="mt-1 text-sm text-neutral-300">
            {comercios.length} {comercios.length === 1 ? "comercio disponible" : "comercios disponibles"}. Elegí uno para ver todo lo que vende.
          </p>
        </div>
        <div className="hidden gap-2 sm:flex">
          {([-1, 1] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => mover(s)}
              aria-label={s < 0 ? "Comercios anteriores" : "Más comercios"}
              className="cursor-pointer rounded-full border border-neutral-600 p-2 hover:border-obrix-orange hover:bg-neutral-800"
            >
              <Icono nombre={s < 0 ? "izquierda" : "derecha"} />
            </button>
          ))}
        </div>
      </div>

      <ul ref={fila} className="-mx-1 mt-4 flex snap-x gap-3 overflow-x-auto px-1 pb-3 pt-1 [scrollbar-color:#525252_transparent] [scrollbar-width:thin]">
        {comercios.map((c) => {
          const elegido = vista.localIds.includes(c.id);
          return (
            <li key={c.id} data-elegido={elegido || undefined} className="w-44 shrink-0 snap-start sm:w-52">
              <EnlaceVista
                href={armarUrl(elegido ? { ...vista, localIds: vista.localIds.filter((id) => id !== c.id), pagina: 1 } : { ...VISTA_INICIAL, localIds: [c.id] }, indice)}
                aria-current={elegido ? "true" : undefined}
                className={`relative flex h-full flex-col overflow-hidden rounded-xl bg-white text-obrix-black ring-2 transition-shadow ${elegido ? "ring-obrix-orange" : "ring-transparent hover:ring-neutral-400"}`}
              >
                <span className="relative block h-20 w-full bg-neutral-200">
                  <Image src={fotoDe(c)} alt="" fill sizes="208px" className="object-cover" />
                </span>
                {elegido && (
                  <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-obrix-orange px-2 py-0.5 text-xs font-semibold text-obrix-black">
                    Elegido <Icono nombre="cerrar" className="h-3 w-3" />
                  </span>
                )}
                <span className="flex flex-1 flex-col p-3">
                  <span className="text-sm font-semibold leading-snug">{c.nombre}</span>
                  <span className="mt-auto pt-1 text-sm text-neutral-600">
                    {c.zona && <span className="block">{c.zona}</span>}
                    {c.productos} {c.productos === 1 ? "producto" : "productos"}
                  </span>
                </span>
              </EnlaceVista>
            </li>
          );
        })}
      </ul>
      {elegidos.length === 1 && <FichaComercio c={elegidos[0]} />}
    </section>
  );
}
