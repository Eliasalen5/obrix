import type { Metadata } from "next";
import Categorias from "@/components/obrix/admin/Categorias";

export const metadata: Metadata = { title: "Categorías y atributos | Obrix" };

export default function Page() {
  return <Categorias />;
}
