import type { Metadata } from "next";
import Link from "next/link";
import { requireAdminSession } from "@/lib/auth/requireAdmin";
import { SECCIONES_ADMIN } from "@/components/obrix/admin/secciones";

export const metadata: Metadata = { title: "Panel de administración | Obrix" };

export default async function AdminDashboard() {
  await requireAdminSession();
  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">Panel de administración</h1>
      <p className="obx-sec mb-4">Catálogo maestro, revisión de lo que cargan los locales y lo que ve la Consola.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECCIONES_ADMIN.map((s) => (
          <Link key={s.href} href={s.href} className="obx-panel block transition-colors hover:border-[#ff6600]">
            <div className="font-semibold">{s.titulo}</div>
            <div className="obx-sec mt-1">{s.texto}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
