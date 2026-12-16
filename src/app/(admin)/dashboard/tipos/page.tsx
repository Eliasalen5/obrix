import type { Metadata } from "next";
import TiposConsola from "@/components/obrix/admin/TiposConsola";

export const metadata: Metadata = { title: "Tipos de la Consola | Obrix" };

export default function Page() {
  return <TiposConsola />;
}
