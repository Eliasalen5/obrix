import { cache } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AvisoLimite from "@/components/obrix/cliente/ofertas/AvisoLimite";
import ComerciosYOfertas from "@/components/obrix/cliente/ofertas/ComerciosYOfertas";
import { linkCategoria, linkSubcategoria } from "@/lib/catalogo/categorias";
import { limiteDeLectura } from "@/lib/obrix/servidor/lectura";
import { explorarOfertas } from "@/lib/obrix/servidor/ofertas";
import { leerObrix } from "@/lib/obrix/servidor/persistencia";
import { armarUrl, rutaDeCategoria } from "@/lib/ofertas/url";
import { leerQueryOfertas } from "@/lib/validators/ofertas";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** El camino después de /ofertas/ (next.config lo pasa en `ruta`). */
const segmentos = (ruta: string | string[] | undefined): string[] => [ruta ?? []].flat().flatMap((r) => r.split("/")).filter(Boolean);

/** La página y sus metadatos comparten la misma lectura: la clave es texto porque las props no siempre son el mismo objeto. */
const cargar = cache(async (claves: string) => {
  const query = JSON.parse(claves) as Awaited<Props["searchParams"]>;
  if (!(await limiteDeLectura()).allowed) return null;
  return leerObrix(() => explorarOfertas(segmentos(query.ruta), leerQueryOfertas(query)));
});

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const r = await cargar(JSON.stringify(await searchParams));
  if (!r) return { title: "Comercios y ofertas | Obrix" };
  const { vista, indice } = r.datos;
  const que = vista.texto || rutaDeCategoria(indice, vista.categoriaId).at(-1)?.nombre;
  const donde = vista.localIds.length === 1 ? indice.locales.find((l) => l.id === vista.localIds[0])?.nombre : undefined;
  const titulo = [que, donde].filter(Boolean).join(" en ") || "Comercios y ofertas";
  return {
    title: `${titulo}${vista.pagina > 1 ? `, página ${vista.pagina}` : ""} | Obrix`,
    description: "Buscá materiales de construcción y compará precios entre comercios.",
    alternates: { canonical: armarUrl(vista, indice) },
  };
}

export default async function OfertasPage({ searchParams }: Props) {
  // Enlaces viejos: /ofertas?categoria=Pinturerías&subcategoria=…
  const query = await searchParams;
  const { categoria, subcategoria } = query;
  if (typeof categoria === "string") {
    redirect(typeof subcategoria === "string" ? linkSubcategoria(categoria, subcategoria) : linkCategoria(categoria));
  }

  const r = await cargar(JSON.stringify(query));
  if (!r) return <AvisoLimite />;
  if (!r.completa) redirect(armarUrl(r.datos.vista, r.datos.indice));
  return <ComerciosYOfertas datos={r.datos} />;
}
