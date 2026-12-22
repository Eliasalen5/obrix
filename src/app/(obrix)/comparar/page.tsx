import type { Metadata } from "next";
import Comparador from "@/components/obrix/cliente/Comparador";

export const metadata: Metadata = { title: "Comparar productos | Obrix" };

export default function CompararPage() {
  return <Comparador />;
}
