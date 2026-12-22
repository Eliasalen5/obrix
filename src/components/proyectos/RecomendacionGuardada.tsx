import { numero, pesos } from "@/lib/proyectos/formato";
import type { ResultadoProyecto } from "@/lib/validators/proyecto";

/** La recomendación tal como se guardó. Mismo marcado que `listaHTML` en montarConsola.ts: si cambia uno, cambia el otro. */
export default function RecomendacionGuardada({ resultado: r, children }: { resultado: ResultadoProyecto; children?: React.ReactNode }) {
  const varios = r.grupos.length > 1;
  return (
    <div className="m ia tarjeta rec">
      <div className="resumen">
        <b>{pesos(r.total)}</b>
        <span>
          {varios ? `en ${r.grupos.length} locales` : "en 1 local"}
          {r.zona ? ` de ${r.zona}` : ""}
        </span>
      </div>
      {r.grupos.map((g, i) => (
        <section key={i} className="local">
          <h3>
            <span>{g.local}</span>
            {varios && <b>{pesos(g.items.reduce((t, it) => t + it.subtotal, 0))}</b>}
          </h3>
          {g.direccion && <p className="dir">{g.direccion}</p>}
          <ul>
            {g.items.map((it, j) => (
              <li key={j} className="li">
                <div className="que">
                  <b>{it.nombre}</b>
                  <small>{it.producto}</small>
                </div>
                <div className="llevas">
                  <span>{it.envases}</span>
                  <small>
                    Necesitás {numero(it.cantidad)} {it.unidad}
                    {it.sobra ? ` · sobran ${it.sobra}` : ""}
                  </small>
                </div>
                <b className="precio">{pesos(it.subtotal)}</b>
                {it.aviso && (
                  <p className="rev">
                    <b>Confirmá con el local:</b> {it.aviso}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {r.sinElegir.length > 0 && (
        <section className="sin">
          <h3>No incluido</h3>
          <ul>
            {r.sinElegir.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {children}
    </div>
  );
}
