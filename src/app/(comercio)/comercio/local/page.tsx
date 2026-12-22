import type { Metadata } from "next";
import DatosLocal from "@/components/obrix/comercio/DatosLocal";

export const metadata: Metadata = { title: "Datos del local | Obrix" };

export default function Page() {
  return <DatosLocal />;
}
