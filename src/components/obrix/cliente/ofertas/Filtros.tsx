"use client";

import { useId, useState, type FormEvent } from "react";
import { alternar, conCambios, rutaDeCategoria, type Vista } from "@/lib/ofertas/url";
import type { DatosOfertas } from "@/lib/obrix/servidor/ofertas";
import type { Faceta } from "@/lib/obrix/dominio/busqueda";
import { EnlaceVista, useNavegacion } from "./navegacion";
import { Icono } from "./Icono";

const VISIBLES = 8;

function Grupo({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details open className="group border-t border-neutral-200 py-3 first:border-t-0 first:pt-0">
      <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-base font-semibold text-obrix-black [&::-webkit-details-marker]:hidden">
        {titulo}
        <Icono nombre="derecha" className="h-4 w-4 text-neutral-500 transition-transform group-open:rotate-90" />
      </summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}

const Cantidad = ({ n }: { n: number }) => <span className="ml-auto pl-2 text-sm tabular-nums text-neutral-500">{n}</span>;

/** Lista con casillas: se pueden elegir varias. Las elegidas van primero para no perderlas en "Ver más". */
function Casillas({ opciones, elegidas, href }: { opciones: Faceta[]; elegidas: string[]; href: (valor: string) => string }) {
  const [todas, setTodas] = useState(false);
  const orden = [...opciones].sort((a, b) => Number(elegidas.includes(b.valor)) - Number(elegidas.includes(a.valor)));
  const lista = todas ? orden : orden.slice(0, Math.max(VISIBLES, elegidas.length));
  return (
    <>
      <ul>
        {lista.map((o) => {
          const marcada = elegidas.includes(o.valor);
          return (
            <li key={o.valor}>
              <EnlaceVista
                href={href(o.valor)}
                aria-current={marcada ? "true" : undefined}
                className={`flex items-center gap-2 rounded-md px-1 py-1.5 text-sm hover:bg-obrix-gray ${marcada ? "font-semibold text-obrix-black" : "text-neutral-800"}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${marcada ? "border-obrix-orange bg-obrix-orange text-obrix-black" : "border-neutral-400 bg-white"}`}
                >
                  {marcada && <Icono nombre="tilde" className="h-3 w-3" />}
                </span>
                {o.etiqueta}
                <Cantidad n={o.cantidad} />
              </EnlaceVista>
            </li>
          );
        })}
      </ul>
      {opciones.length > VISIBLES && (
        <button type="button" onClick={() => setTodas(!todas)} className="mt-1 cursor-pointer px-1 py-1 text-sm font-medium text-obrix-black underline">
          {todas ? "Ver menos" : `Ver las ${opciones.length}`}
        </button>
      )}
    </>
  );
}

function FiltroPrecio({ vista, ir }: { vista: Vista; ir: (c: Partial<Vista>) => void }) {
  const id = useId();
  const aplicar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const leer = (campo: string) => {
      const n = Math.round(Number(f.get(campo)));
      return f.get(campo) && Number.isFinite(n) && n >= 0 ? n : null;
    };
    let [min, max] = [leer("min"), leer("max")];
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    ir({ precioMin: min, precioMax: max });
  };
  const campo = "w-full min-w-0 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm text-obrix-black placeholder:text-neutral-500";
  return (
    // La clave reinicia los campos cuando el precio cambia desde otro lado (atrás, quitar filtro)
    <form key={`${vista.precioMin}-${vista.precioMax}`} onSubmit={aplicar} className="flex items-center gap-2 px-1">
      <label htmlFor={`${id}-min`} className="sr-only">Precio mínimo</label>
      <input id={`${id}-min`} name="min" type="number" min={0} inputMode="numeric" placeholder="Mínimo" defaultValue={vista.precioMin ?? ""} className={campo} />
      <span aria-hidden="true" className="text-neutral-500">a</span>
      <label htmlFor={`${id}-max`} className="sr-only">Precio máximo</label>
      <input id={`${id}-max`} name="max" type="number" min={0} inputMode="numeric" placeholder="Máximo" defaultValue={vista.precioMax ?? ""} className={campo} />
      <button type="submit" aria-label="Aplicar precio" className="cursor-pointer rounded-lg bg-obrix-black p-2 text-white hover:bg-neutral-700">
        <Icono nombre="derecha" />
      </button>
    </form>
  );
}

export default function Filtros({ datos }: { datos: DatosOfertas }) {
  const { vista, indice, facetas } = datos;
  const { ir } = useNavegacion();
  const a = (cambios: Partial<Vista>) => conCambios(vista, cambios, indice);
  const ruta = rutaDeCategoria(indice, vista.categoriaId);

  return (
    <div>
      <Grupo titulo="Categoría">
        {ruta.length > 0 && (
          <ul className="mb-1">
            {[{ id: null, nombre: "Todas las categorías" }, ...ruta].map((c, i) => {
              const actual = i === ruta.length;
              return (
                <li key={c.id ?? 0} style={{ paddingLeft: i * 10 }}>
                  {actual ? (
                    <p aria-current="true" className="border-l-4 border-obrix-orange px-2 py-1 text-sm font-semibold text-obrix-black">{c.nombre}</p>
                  ) : (
                    <EnlaceVista href={a({ categoriaId: c.id, atributos: {} })} className="flex items-center gap-1 rounded-md px-1 py-1 text-sm text-neutral-700 hover:bg-obrix-gray">
                      <Icono nombre="izquierda" className="h-3 w-3" />
                      {c.nombre}
                    </EnlaceVista>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <ul style={{ paddingLeft: ruta.length * 10 }}>
          {facetas.categorias.map((f) => (
            <li key={f.valor}>
              <EnlaceVista href={a({ categoriaId: Number(f.valor), atributos: {} })} className="flex items-center rounded-md px-1 py-1.5 text-sm text-neutral-800 hover:bg-obrix-gray">
                {f.etiqueta}
                <Cantidad n={f.cantidad} />
              </EnlaceVista>
            </li>
          ))}
        </ul>
      </Grupo>

      {facetas.locales.length > 0 && (
        <Grupo titulo="Comercio">
          <Casillas opciones={facetas.locales} elegidas={vista.localIds.map(String)} href={(v) => a({ localIds: alternar(vista.localIds, Number(v)) })} />
        </Grupo>
      )}

      <Grupo titulo="Precio">
        <FiltroPrecio vista={vista} ir={(c) => ir(a(c))} />
      </Grupo>

      {facetas.atributos.map((f) => (
        <Grupo key={f.clave} titulo={f.nombre}>
          <Casillas
            opciones={f.valores}
            elegidas={vista.atributos[f.clave] ?? []}
            href={(v) => a({ atributos: { ...vista.atributos, [f.clave]: alternar(vista.atributos[f.clave] ?? [], v) } })}
          />
        </Grupo>
      ))}

      {facetas.marcas.length > 0 && (
        <Grupo titulo="Marca">
          <Casillas opciones={facetas.marcas} elegidas={vista.marcaIds.map(String)} href={(v) => a({ marcaIds: alternar(vista.marcaIds, Number(v)) })} />
        </Grupo>
      )}
    </div>
  );
}
