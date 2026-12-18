import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { proyectoService } from "@/lib/services/proyecto.service";
import type { ResultadoProyecto, TurnoProyecto } from "@/lib/validators/proyecto";
import { fecha, numero, pesos } from "../formato";

export const metadata: Metadata = { title: "Proyecto | Obrix" };
export const dynamic = "force-dynamic";

export default async function ProyectoPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const proyecto = userId ? await proyectoService.obtener(userId, (await params).id) : null;
  if (!proyecto) notFound();

  const resultado = proyecto.resultado as unknown as ResultadoProyecto;
  const turnos = proyecto.turnos as unknown as TurnoProyecto[];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/cliente/proyectos" className="text-sm text-zinc-600 hover:underline dark:text-zinc-400">
        ← Mis proyectos
      </Link>
      <h1 className="mt-3 text-2xl font-semibold">{proyecto.titulo}</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        {fecha(proyecto.updatedAt)} · precios de ese día, pueden haber cambiado
      </p>

      <section className="mt-6 rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
        <p>{resultado.mensaje}</p>
        {resultado.grupos.map((g, i) => (
          <div key={i} className="mt-4">
            <h2 className="flex justify-between gap-3 border-b-2 border-current pb-1 font-semibold">
              <span>{g.local}</span>
              {g.distanciaKm != null && <span className="text-sm font-normal opacity-70">{numero(g.distanciaKm)} km</span>}
            </h2>
            <ul>
              {g.items.map((it, j) => (
                <li key={j} className="flex justify-between gap-4 border-b border-zinc-200 py-2 dark:border-zinc-800">
                  <div>
                    <div>
                      {it.nombre} · {numero(it.cantidad)} {it.unidad}
                    </div>
                    <div className="text-sm opacity-70">
                      {it.producto} · {it.envases}
                    </div>
                  </div>
                  <span className="whitespace-nowrap font-semibold">{pesos(it.subtotal)}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <p className="mt-3 flex justify-between text-lg font-bold">
          <span>Total</span>
          <span>{pesos(resultado.total)}</span>
        </p>
        {resultado.sinElegir.length > 0 && <p className="mt-2 text-sm opacity-70">No incluido: {resultado.sinElegir.join("; ")}</p>}
      </section>

      <details className="mt-4 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
        <summary className="cursor-pointer font-medium">Ver la conversación</summary>
        <div className="mt-4 flex flex-col gap-2">
          {turnos.map((t, i) => (
            <div
              key={i}
              className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-[15px] ${
                t.rol === "cli" ? "self-end bg-obrix-black text-obrix-white dark:border dark:border-zinc-700" : "self-start bg-obrix-gray text-obrix-black"
              }`}
            >
              {t.texto}
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
