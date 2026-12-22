import type { Metadata } from "next";
import Historial from "@/components/obrix/comercio/Historial";

export const metadata: Metadata = { title: "Historial de importaciones | Obrix" };

export default function Page() {
  return <Historial />;
}
