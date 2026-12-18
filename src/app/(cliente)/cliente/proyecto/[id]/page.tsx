import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import BotonPedido from "@/components/pedidos/BotonPedido";
import BotonNuevoProyecto from "@/components/proyectos/BotonNuevoProyecto";
import MensajeFinal from "@/components/proyectos/MensajeFinal";
import RecomendacionGuardada from "@/components/proyectos/RecomendacionGuardada";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { fecha } from "@/lib/proyectos/formato";
import { gruposPedibles } from "@/lib/pedidos/pedible";
import { pedidoService } from "@/lib/services/pedido.service";
import { proyectoService } from "@/lib/services/proyecto.service";
import type { ResultadoProyecto, TurnoProyecto } from "@/lib/validators/proyecto";
import "@/components/obrix/consola/consola.css";

export const metadata: Metadata = { title: "Proyecto | Obrix" };
export const dynamic = "force-dynamic";

export default async function ProyectoPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const proyecto = userId ? await proyectoService.obtener(userId, (await params).id) : null;
  if (!userId || !proyecto) notFound();

  const resultado = proyecto.resultado as unknown as ResultadoProyecto;
  const sePuedePedir = gruposPedibles(resultado) !== null;
  const pedidos = await pedidoService.deProyecto(userId, proyecto.id, resultado);
  // El último turno es el mensaje de la recomendación: va junto a la lista de compra
  const turnos = (proyecto.turnos as unknown as TurnoProyecto[]).slice(0, -1);

  return (
    <div className="consola plena">
      <div className="pane">
        <header className="cabecera">
          <h1>{proyecto.titulo}</h1>
          <p>
            {fecha(proyecto.updatedAt)}
            {resultado.zona ? ` · ${resultado.zona}` : ""}
          </p>
        </header>
        <div className="msgs" key={proyecto.id}>
          {turnos.map((t, i) => (
            <div key={i} className={`m ${t.rol === "hola" ? "ia" : t.rol}`}>
              {t.texto}
            </div>
          ))}
          <MensajeFinal>{resultado.mensaje}</MensajeFinal>
          <RecomendacionGuardada resultado={resultado}>
            {sePuedePedir && <BotonPedido clave={proyecto.clave} total={resultado.total} locales={resultado.grupos.length} hechos={pedidos} />}
          </RecomendacionGuardada>
        </div>
        <div className="cierre">
          <p>Proyecto guardado. Los precios son de ese día y pueden haber cambiado.</p>
          <BotonNuevoProyecto />
        </div>
      </div>
    </div>
  );
}
