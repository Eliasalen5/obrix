import type { Metadata } from "next";
import { Suspense } from "react";
import Buscador from "@/components/obrix/cliente/Buscador";

export const metadata: Metadata = {
  title: "Buscar materiales | Obrix",
  description: "Buscá materiales de construcción y compará precios entre locales.",
};

export default function OfertasPage() {
  return (
    <Suspense fallback={null}>
      <Buscador />
    </Suspense>
  );
}
