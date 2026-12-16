import type { Metadata } from "next";
import EntornoPruebas from "@/components/obrix/admin/EntornoPruebas";

export const metadata: Metadata = { title: "Entorno de pruebas | Obrix" };

export default function Page() {
  return <EntornoPruebas />;
}
