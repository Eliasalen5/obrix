import type { Metadata } from "next";
import OfertasDeLocal from "@/components/obrix/admin/OfertasDeLocal";

export const metadata: Metadata = { title: "Productos del local | Obrix" };

export default function Page() {
  return <OfertasDeLocal />;
}
