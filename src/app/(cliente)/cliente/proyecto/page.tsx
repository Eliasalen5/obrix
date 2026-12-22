import type { Metadata } from "next";
import Consola from "@/components/obrix/consola/Consola";

export const metadata: Metadata = { title: "Proyectos | Obrix" };

export default function ProyectosPage() {
  return (
    <>
      <h1 className="sr-only">Proyectos</h1>
      <Consola plena />
    </>
  );
}
