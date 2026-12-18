/* eslint-disable @typescript-eslint/no-explicit-any */
// Consola de Obrix: la vista del cliente (chat + lista de compra + recomendación). El motor por etapas corre
// por dentro; su seguimiento (entradas, salidas y controles de cada etapa) solo se escribe en la consola del
// navegador cuando se pide (ver `seguimientoActivo`). Los locales y sus ofertas salen del catálogo de Obrix.
import type { CatalogoConsola } from '@/lib/obrix/dominio/consola';
import type { ProyectoInput } from '@/lib/validators/proyecto';
import { motor } from '@/lib/obrix/motor';
import './consola.css';

const esc = (s: unknown) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pesos = (x: number) => '$ ' + Math.round(x).toLocaleString('es-AR');
const num = (x: number) => (Math.round(x * 100) / 100).toLocaleString('es-AR');

const HTML = `
<section class="pane cliente" aria-label="Asistente de Obrix">
  <div class="msgs" data-id="msgs" aria-live="polite"></div>
  <div class="chips" data-id="chips"></div>
  <form data-id="form">
    <textarea data-id="txt" rows="2" aria-label="Mensaje"></textarea>
    <div class="pie">
      <button class="prim" data-id="enviar">Calcular materiales</button>
    </div>
  </form>
</section>`;

/** Seguimiento del motor en la consola del navegador: en desarrollo, o en producción con ?obrixTrace=1. */
function seguimientoActivo(): boolean {
  if (typeof window === 'undefined') return false;
  return process.env.NODE_ENV !== 'production' || new URLSearchParams(window.location.search).has('obrixTrace');
}

/** La IA vive en el servidor (la clave no sale de ahí): el motor la usa como `sample.json(prompt)`. */
const iaDelServidor = {
  async json(prompt: string, opciones?: { signal?: AbortSignal }) {
    let r: Response;
    try {
      r = await fetch('/api/v1/obrix/consola/ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
        signal: opciones?.signal,
      });
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') throw e;
      throw { code: 'sin_red', message: 'No se pudo conectar con la IA. Revisá tu conexión.' };
    }
    const cuerpo = await r.json().catch(() => null);
    if (!r.ok) throw { code: cuerpo?.code ?? 'ia_caida', message: cuerpo?.error ?? 'La IA no respondió bien.' };
    return cuerpo.data;
  },
};

/** La sesión sigue viva mientras el catálogo no cambie: se puede ir a otra pantalla y volver. */
let guardada: { firma: string; F: any; escritos: Set<string>; clave: string; enviado: string } | null = null;

function firmaCatalogo(c: CatalogoConsola): string {
  return c.locales
    .map((l) => `${l.id}@${l.ubicacion ? l.ubicacion.lat + ',' + l.ubicacion.lng : '-'}:` + l.ofertas.map((o) => `${o.id}=${o.precio}/${o.stock}/${o.tipoId}/${(o.avisos ?? []).join('|')}`).join(';'))
    .join('|');
}

/** A quién avisa la sesión cuando cambia: a la Consola montada ahora, o a nadie. */
let avisar: (sesion?: any) => void = () => {};
let ultimoEventoLogueado = 0;

function loguear(sesion: any) {
  if (!seguimientoActivo() || !sesion?.eventos) return;
  const eventos: any[] = sesion.eventos;
  if (!eventos.length) {
    ultimoEventoLogueado = 0;
    return;
  }
  for (const e of eventos) {
    if (e.n <= ultimoEventoLogueado) continue;
    console.log(`[obrix] #${e.n} E${e.etapa} ${e.tipo} · ${e.titulo}${e.ms != null ? ` (${e.ms} ms)` : ''}${e.resumen ? ` — ${e.resumen}` : ''}`, e.datos);
    ultimoEventoLogueado = e.n;
  }
}

/** Arma la Consola dentro de `raiz`. Devuelve una función para desmontarla. */
export function montarConsola(
  raiz: HTMLElement,
  catalogo: CatalogoConsola,
  alGuardar?: (proyecto: ProyectoInput) => Promise<boolean>,
): () => void {
  const O = motor() as any;
  const BARRIOS: Record<string, { lat: number; lng: number }> = O.datos.locales.BARRIOS;
  const LOCALES = catalogo.locales;
  // Avisos de los controles del catálogo, por oferta: la oferta llega igual, con el aviso a la vista
  const AVISOS = new Map<string, string[]>(LOCALES.flatMap((l) => l.ofertas.filter((o) => o.avisos?.length).map((o) => [o.id, o.avisos!] as [string, string[]])));
  const avisosDe = (it: any): string[] => [...new Set<string>((it.lineas ?? []).flatMap((x: any) => AVISOS.get(x.ofertaId) ?? []))];
  raiz.classList.add('consola');
  raiz.innerHTML = HTML;
  const $ = (id: string) => raiz.querySelector(`[data-id="${id}"]`) as any;
  let vivo = true;

  const firma = firmaCatalogo(catalogo);
  let pendiente = false;
  const repintar = (sesion?: any) => {
    loguear(sesion);
    if (!vivo || pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      if (vivo) pintarCliente();
    });
  };
  if (!guardada || guardada.firma !== firma) {
    ultimoEventoLogueado = 0;
    const F = O.flujoV2.crear({ sample: async () => iaDelServidor, locales: LOCALES, alCambiar: (sesion: any) => avisar(sesion) });
    guardada = { firma, F, escritos: new Set(), clave: crypto.randomUUID(), enviado: '' };
  }
  const actual = guardada;
  const { F, escritos } = actual;
  const vistos = new Set<string>(); // lo que ya se pintó en esta vista (para animar solo lo nuevo)
  const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let tipeo: { key: string; n: number } | null = null;
  let reloj: ReturnType<typeof setInterval> | null = null;
  let relojKey = '';
  const S = F.sesion;

  /* ───────── Vista del cliente ───────── */
  function listaHTML(v: any) {
    const l = v.lista;
    return (
      l.grupos
        .map(
          (g: any) =>
            `<div class="local"><h4>${esc(g.local)}<span>${g.distanciaKm != null ? num(g.distanciaKm) + ' km' : ''}</span></h4>` +
            g.items
              .map(
                (it: any) =>
                  `<div class="li"><span>${esc(it.nombre)} · ${num(it.cantidad)} ${esc(it.unidad)}</span><b>${pesos(it.subtotal)}</b>` +
                  `<small>${esc(it.producto)} · ${esc(it.envases)}${it.sobrante ? ` · sobran ${num(it.sobrante)} ${esc(it.unidadOpcion)}` : ''}${it.stockSinConfirmar ? ' · stock sin confirmar' : ''}</small>` +
                  (it.coincidencia !== 'coincide' ? `<span class="rev">Revisar: ${esc(it.diferencias.join('; '))}</span>` : '') +
                  (avisosDe(it).length ? `<span class="aviso">Dato del local sin revisar: ${esc(avisosDe(it).join(' '))}</span>` : '') +
                  `</div>`,
              )
              .join('') +
            `</div>`,
        )
        .join('') +
      `<div class="total"><span>Total · ${l.locales === 1 ? '1 local' : l.locales + ' locales'}</span><span>${pesos(l.total)}</span></div>` +
      (v.sinElegir.length ? `<p class="nota" style="margin-top:8px">No incluido: ${esc(v.sinElegir.map((x: any) => `${x.nombre} (${x.motivo})`).join('; '))}</p>` : '')
    );
  }
  /** Cada mensaje de la IA se "escribe" una sola vez; mientras se escribe, lo que sigue espera. */
  function pintarCliente() {
    const t: string[] = [];
    let bloquear = false;
    const nuevo = (key: string) => {
      const n = !vistos.has(key);
      vistos.add(key);
      return n ? ' nuevo' : '';
    };
    const burbuja = (cls: string, texto: string, key: string) => {
      if (bloquear) return;
      const delIA = cls.startsWith('ia');
      if (delIA && !escritos.has(key)) {
        if (sinMovimiento) escritos.add(key);
        else {
          if (!tipeo || tipeo.key !== key) tipeo = { key, n: 0 };
          bloquear = true;
          t.push(`<div class="m ${cls} escribiendo" data-tipeo="${esc(key)}"><span data-t>${esc(texto.slice(0, tipeo.n))}</span><span class="cursor" aria-hidden="true"></span></div>`);
          iniciarTipeo(key, texto);
          return;
        }
      }
      t.push(`<div class="m ${cls}${nuevo(key)}">${esc(texto)}</div>`);
    };
    const bloque = (html: string, key: string) => {
      if (!bloquear) t.push(html.replace('class="m ', `class="m${nuevo(key)} `));
    };
    S.turnos
      .filter(([r]: any) => r !== 'nota')
      .forEach(([r, x]: any, idx: number) => burbuja(r === 'hola' ? 'ia' : r, x, `${idx}:${r}:${x}`));
    if (S.fase === 'ubicacion' && !S.ocupado) {
      const err = S.e4.error ? `<p style="color:var(--bad)">${esc(S.e4.error)}</p>${S.ubicacion ? `<button class="prim" type="button" data-id="reint">Reintentar</button>` : ''}` : '';
      bloque(`<div class="m ia tarjeta"><h3>Ya tengo tu lista.</h3><p>Para decirte dónde te conviene comprar, ¿dónde estás?</p>${err}
        <label class="campo">Barrio<select data-id="barrio"><option value="">Elegí tu barrio…</option>${Object.keys(BARRIOS)
          .map((b) => `<option${S.ubicacion && S.ubicacion.etiqueta === b ? ' selected' : ''}>${esc(b)}</option>`)
          .join('')}</select></label>
        <p class="o">o</p>
        <label class="campo">Coordenadas (por ejemplo, copiadas de un mapa)<input data-id="coords" inputmode="decimal" placeholder="-34.588, -58.430"></label>
        <label class="campo">¿Algo que prefieras? (opcional)<input data-id="pref" placeholder="lo más cerca, todo en un lugar, no tengo auto…" value="${esc(S.preferencia)}"></label>
        <p data-id="uerr" style="color:var(--bad);margin:8px 0 0"></p>
        <div style="margin-top:10px"><button class="prim" type="button" data-id="ubicar">Ver dónde comprar</button></div></div>`, 'ubicacion');
    }
    const v = F.vista();
    if (v && S.fase === 'recomendado') {
      burbuja('ia', v.mensaje, `rec:${v.mensaje}`);
      bloque(
        `<div class="m ia tarjeta">${v.usada != null ? `<div class="usando"><span>Viendo: <b>${esc(v.altTitulo || 'otra opción')}</b></span><button class="ghost" type="button" data-alt="">Volver a la recomendación</button></div>` : ''}${listaHTML(v)}` +
          v.alternativas
            .filter((a: any) => a.i !== v.usada)
            .map((a: any) => `<div class="alt">${a.titulo ? `<b>${esc(a.titulo)}</b>` : ''}<p>${esc(a.texto)}</p><button class="ghost" type="button" data-alt="${a.i}">Usar esta</button></div>`)
            .join('') +
          `</div>`,
        'tarjeta',
      );
      if (S.e4.error && !bloquear) t.push(`<div class="m sis">${esc(S.e4.error)}</div>`);
    }
    if (S.ocupado) t.push(`<div class="m ia pensando" role="status"><span class="puntos" aria-hidden="true"><i></i><i></i><i></i></span><span class="etiqueta">${S.fase === 'recomendando' ? 'Buscando la mejor opción…' : 'Pensando…'}</span></div>`);
    $('msgs').innerHTML = t.join('');
    $('msgs').scrollTo({ top: $('msgs').scrollHeight, behavior: sinMovimiento ? 'auto' : 'smooth' });
    const ops = S.ocupado || bloquear || S.fase !== 'charla' ? [] : S.turnos.length === 1 ? O.conversacionV2.INICIOS : S.estado.opciones || [];
    $('chips').innerHTML = ops.map((o: string) => `<button class="chip" type="button">${esc(o)}</button>`).join('');
    $('txt').placeholder =
      S.fase === 'recomendado' ? '¿Querés otra cosa?' : S.turnos.length <= 1 ? 'Contá qué querés hacer. Ej: quiero hacer una parrilla de 1,5 m en el fondo, con ladrillo y cemento.' : 'Escribí tu respuesta…';
    $('enviar').textContent = S.turnos.length <= 1 && S.fase === 'charla' ? 'Calcular materiales' : 'Enviar';
    $('txt').disabled = S.ocupado;
    $('enviar').disabled = S.ocupado || !$('txt').value.trim();
    $('form').setAttribute('aria-busy', String(S.ocupado));
    if (!S.ocupado && !bloquear && S.fase !== 'ubicacion' && document.activeElement === document.body) $('txt').focus({ preventScroll: true });
    if ($('ubicar')) {
      $('ubicar').onclick = () => {
        const b = $('barrio').value,
          c = $('coords').value.trim(),
          pref = $('pref').value;
        if (c) {
          const m = c.match(/(-?\d+(?:[.,]\d+)?)[\s,;]+(-?\d+(?:[.,]\d+)?)/);
          const lat = m && Number(m[1].replace(',', '.')),
            lng = m && Number(m[2].replace(',', '.'));
          if (!m || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) {
            $('uerr').textContent = 'No entendí las coordenadas: escribí latitud y longitud, por ejemplo -34.588, -58.430.';
            return;
          }
          F.ubicar({ lat, lng }, `coordenadas ${lat.toFixed(4)}, ${lng.toFixed(4)}`, pref);
        } else if (b) F.ubicar({ ...BARRIOS[b] }, b, pref);
        else $('uerr').textContent = 'Elegí un barrio o escribí coordenadas.';
      };
    }
    if ($('reint')) $('reint').onclick = () => F.reintentar();
    guardarSiHayResultado();
  }

  /** Guarda el proyecto cuando hay recomendación; si cambia (otra opción, otro pedido), lo actualiza. */
  function guardarSiHayResultado() {
    if (!alGuardar || S.fase !== 'recomendado' || S.ocupado) return;
    const v = F.vista();
    if (!v) return;
    const proyecto: ProyectoInput = {
      clave: actual.clave,
      turnos: [
        ...S.turnos.filter(([r]: any) => r !== 'nota').map(([r, x]: any) => ({ rol: r, texto: String(x).slice(0, 4000) })),
        { rol: 'ia' as const, texto: String(v.mensaje).slice(0, 4000) },
      ].slice(-100),
      resultado: {
        mensaje: String(v.mensaje).slice(0, 3000),
        total: v.lista.total,
        grupos: v.lista.grupos.map((g: any) => ({
          local: g.local,
          distanciaKm: g.distanciaKm ?? null,
          items: g.items.map((it: any) => ({ nombre: it.nombre, cantidad: it.cantidad, unidad: it.unidad, producto: it.producto, envases: it.envases, subtotal: it.subtotal })),
        })),
        sinElegir: v.sinElegir.map((x: any) => `${x.nombre} (${x.motivo})`.slice(0, 400)),
      },
    };
    const huella = JSON.stringify(proyecto);
    if (huella === actual.enviado) return;
    actual.enviado = huella;
    alGuardar(proyecto).then(
      (ok) => { if (!ok) actual.enviado = ''; },
      () => { actual.enviado = ''; },
    );
  }

  function iniciarTipeo(key: string, texto: string) {
    if (reloj && relojKey === key) return;
    detenerTipeo();
    relojKey = key;
    const paso = Math.max(1, Math.ceil(texto.length / 140)); // un mensaje largo no tarda más de ~3 s
    reloj = setInterval(() => {
      if (!vivo || !tipeo || tipeo.key !== key) return detenerTipeo();
      tipeo.n = Math.min(texto.length, tipeo.n + paso);
      const el = $('msgs').querySelector('[data-tipeo]') as HTMLElement | null;
      if (el) {
        const tx = el.querySelector('[data-t]');
        if (tx) tx.textContent = texto.slice(0, tipeo.n);
        $('msgs').scrollTop = $('msgs').scrollHeight;
      }
      if (tipeo.n >= texto.length) {
        escritos.add(key);
        tipeo = null;
        detenerTipeo();
        pintarCliente();
      }
    }, 18);
  }
  function detenerTipeo() {
    if (reloj) clearInterval(reloj);
    reloj = null;
  }

  /* ───────── Eventos ───────── */
  $('form').addEventListener('submit', (ev: Event) => {
    ev.preventDefault();
    const t = $('txt').value;
    if (!t.trim()) return;
    $('txt').value = '';
    ajustarAlto();
    F.enviar(t);
  });
  const ajustarAlto = () => {
    $('txt').style.height = 'auto';
    $('txt').style.height = Math.min($('txt').scrollHeight, 160) + 'px';
    $('enviar').disabled = S.ocupado || !$('txt').value.trim();
  };
  $('txt').addEventListener('input', ajustarAlto);
  $('txt').addEventListener('keydown', (ev: KeyboardEvent) => {
    if (ev.key === 'Enter' && !ev.shiftKey) {
      ev.preventDefault();
      $('form').requestSubmit();
    }
  });
  $('chips').addEventListener('click', (ev: any) => {
    const b = ev.target.closest('.chip');
    if (b) F.enviar(b.textContent);
  });
  $('msgs').addEventListener('click', (ev: any) => {
    const b = ev.target.closest('[data-alt]');
    if (b) F.usarAlternativa(b.dataset.alt === '' ? null : b.dataset.alt);
  });
  avisar = repintar;
  pintarCliente();
  return () => {
    vivo = false;
    detenerTipeo();
    if (avisar === repintar) avisar = () => {};
    raiz.innerHTML = '';
    raiz.classList.remove('consola');
  };
}
