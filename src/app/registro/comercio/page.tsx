import { Suspense } from "react";
import type { Metadata } from "next";
import RegistroComercioForm from "./RegistroComercioForm";

export const metadata: Metadata = { title: "Registrá tu comercio | Obrix" };

export default function RegistroComercioPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm">Cargando...</div>}>
      <RegistroComercioForm />
    </Suspense>
  );
}
