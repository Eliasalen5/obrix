import type { Metadata } from "next";
import MisProductos from "@/components/obrix/comercio/MisProductos";

export const metadata: Metadata = { title: "Mis productos | Obrix" };

export default function Page() {
  return <MisProductos />;
}
