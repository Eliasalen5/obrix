import type { Metadata } from "next";
import Consola from "@/components/obrix/consola/Consola";

export const metadata: Metadata = { title: "Nuevo proyecto | Obrix" };

export default function NuevoProyectoPage() {
  return (
    <>
      <h1 className="sr-only">Proyecto con el asistente de Obrix</h1>
      <Consola plena />
    </>
  );
}
