import type { Metadata } from "next";
import CargarProducto from "@/components/obrix/comercio/CargarProducto";

export const metadata: Metadata = { title: "Cargar producto | Obrix" };

export default function Page() {
  return <CargarProducto />;
}
