import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { proyectoService } from "@/lib/services/proyecto.service";
import { fecha, pesos } from "@/lib/proyectos/formato";

export const metadata: Metadata = { title: "Mis proyectos | Obrix" };
export const dynamic = "force-dynamic";

export default async function MisProyectosPage() {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const proyectos = userId ? await proyectoService.listar(userId) : [];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Mis proyectos</h1>
      <p className="mt-1 text-sm text-zinc-600">
        Se guardan las conversaciones con el asistente que llegaron a una recomendación.
      </p>

      {proyectos.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-zinc-300 p-6 text-center text-sm">
          <p>Todavía no tenés proyectos.</p>
          <Link href="/cliente/proyecto" className="mt-3 inline-block rounded-full bg-obrix-orange px-5 py-2 font-semibold text-obrix-black">
            Empezar uno
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {proyectos.map((p) => (
            <li key={p.id}>
              <Link
                href={`/cliente/proyectos/${p.id}`}
                className="block rounded-xl border border-zinc-200 p-4 transition-colors hover:border-obrix-orange"
              >
                <div className="flex items-start justify-between gap-4">
                  <h2 className="font-medium">{p.titulo}</h2>
                  <span className="whitespace-nowrap font-semibold">{pesos(p.total)}</span>
                </div>
                <p className="mt-1 text-sm text-zinc-600">
                  {fecha(p.updatedAt)} · {p.locales}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
