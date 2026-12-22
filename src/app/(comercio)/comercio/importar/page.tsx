import type { Metadata } from "next";
import ImportarExcel from "@/components/obrix/comercio/ImportarExcel";

export const metadata: Metadata = { title: "Importar lista | Obrix" };

export default function Page() {
  return <ImportarExcel />;
}
