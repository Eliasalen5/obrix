import type { Metadata } from "next";
import Catalogo from "@/components/obrix/admin/Catalogo";

export const metadata: Metadata = { title: "Catálogo | Obrix" };

export default function Page() {
  return <Catalogo />;
}
