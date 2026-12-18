import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Ficha from "@/components/obrix/cliente/Ficha";
import AvisoLimite from "@/components/obrix/cliente/ofertas/AvisoLimite";
import { limiteDeLectura } from "@/lib/obrix/servidor/lectura";
import { detalleDeProducto } from "@/lib/obrix/servidor/ofertas";
import { leerObrix } from "@/lib/obrix/servidor/persistencia";
import { idProductoSchema } from "@/lib/validators/obrix";

type Props = { params: Promise<{ id: string }> };

const cargar = cache(async (texto: string) => {
  const id = idProductoSchema.safeParse(texto);
  if (!id.success) return null;
  if (!(await limiteDeLectura()).allowed) return "limite" as const;
  return leerObrix(() => detalleDeProducto(id.data));
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await cargar((await params).id);
  if (!p || p === "limite") return { title: "Producto | Obrix" };
  const n = p.ofertas.length;
  return {
    title: `${p.nombre} | Obrix`,
    description: n ? `${p.nombre}: compará el precio en ${n} ${n === 1 ? "comercio" : "comercios"}.` : p.nombre,
  };
}

export default async function ProductoPage({ params }: Props) {
  const p = await cargar((await params).id);
  if (p === "limite") return <AvisoLimite />;
  if (!p) notFound();
  return <Ficha p={p} />;
}
