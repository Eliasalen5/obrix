import Link from "next/link";
import { PageHeader } from "@/components/ui";

export default function ComercioPanel() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Resumen"
        title="Tu negocio de un vistazo"
        description="Gestioná tus productos y seguí la actividad de tu comercio."
      />
      <Link
        href="/comercio/ofertas"
        className="inline-block rounded-full bg-obrix-orange px-5 py-2.5 text-sm font-semibold text-obrix-black transition-colors hover:bg-[#e85c00]"
      >
        Ir a mis productos
      </Link>
    </div>
  );
}
