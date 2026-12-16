import type { Metadata } from "next";
import QueVeLaConsola from "@/components/obrix/admin/QueVeLaConsola";

export const metadata: Metadata = { title: "Qué ve la Consola | Obrix" };

export default function Page() {
  return <QueVeLaConsola />;
}
