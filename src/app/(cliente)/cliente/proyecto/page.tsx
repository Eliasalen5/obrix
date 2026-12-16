import type { Metadata } from "next";
import PaginaObrix from "@/components/obrix/PaginaObrix";
import Consola from "@/components/obrix/consola/Consola";

export const metadata: Metadata = { title: "Nuevo proyecto | Obrix" };

export default function NuevoProyectoPage() {
  return (
    <PaginaObrix>
      <h1 className="text-2xl font-semibold">Nuevo proyecto</h1>
      <p className="obx-sec mb-4 mt-1">Contale a Obrix qué querés hacer y te armamos la lista y te decimos dónde conviene comprar.</p>
      <Consola />
    </PaginaObrix>
  );
}
