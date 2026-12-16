import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Ficha from "@/components/obrix/cliente/Ficha";

export const metadata: Metadata = { title: "Producto | Obrix" };

export default async function ProductoPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return <Ficha id={id} />;
}
