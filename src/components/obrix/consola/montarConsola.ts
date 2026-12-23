/* eslint-disable @typescript-eslint/no-explicit-any */
// Consola de Obrix: la vista del cliente (chat + lista de compra + recomendación). El motor por etapas corre
// por dentro; su seguimiento (entradas, salidas y controles de cada etapa) solo se escribe en la consola del
// navegador cuando se pide (ver `seguimientoActivo`). Los locales y sus ofertas salen del catálogo de Obrix.
import type { CatalogoConsola } from '@/lib/obrix/dominio/consola';
import type { ProyectoInput } from '@/lib/validators/proyecto';
import { pedidoApi, rutaPedidos, textoPedir } from '@/lib/api/pedidoClient';
import { contenidoDe, gruposPedibles } from '@/lib/pedidos/pedible';
import { resultadoDe } from './resultado';
import { motor } from '@/lib/obrix/motor';
import { obrixLecturaApi } from '@/lib/api/obrixLecturaClient';
import { esZona, ZONAS, type Zona } from '@/lib/zonas';
import { alPedirChatNuevo, borrarChat, guardarChat, hayQueContinuar, leerChat, olvidarContinuar, pedirChatNuevo, puedeVerChat, VOLVER_A_CONSOLA } from '@/lib/obrix/cliente/chatGuardado';
import './consola.css';

const esc = (s: unknown) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pesos = (x: number) => '$ ' + Math.round(x).toLocaleString('es-AR');
const num = (x: number) => (Math.round(x * 100) / 100).toLocaleString('es-AR');

const HTML = `
<section class="pane cliente" aria-label="Asistente de Obrix">
  <div class="msgs" data-id="msgs" aria-live="polite"></div>
  <p class="guia">Detallá medidas, cantidad y tipo de ambiente: armo la lista de materiales y te digo dónde conviene comprar.</p>
  <div class="chips" data-id="chips"></div>
  <form data-id="form">
    <textarea data-id="txt" rows="2" aria-label="Mensaje"></textarea>
    <div class="pie">
      <button class="prim" data-id="enviar">Enviar</button>
    </div>
  </form>
  <button class="ghost nueva" type="button" data-id="nueva" hidden>Empezar de nuevo</button>
</section>`;

const chipsHTML = (opciones: string[]) => opciones.map((o) => `<button class="chip" type="button">${esc(o)}</button>`).join('');
const PLACEHOLDER_INICIAL = 'Contá qué querés hacer. Ej: quiero hacer una parrilla de 1,5 m en el fondo, con ladrillo y cemento.';
/** Un mensaje a medio escribir. `reservar`: lo que falta ya ocupa su lugar, así nada se corre. */
const escribiendoHTML = (cls: string, marca: string, key: string, texto: string, n: number, reservar: boolean) =>
  `<div class="m ${cls} escribiendo"${marca} data-tipeo="${esc(key)}"><span data-t>${esc(texto.slice(0, n))}</span><span class="cursor" aria-hidden="true"></span>${reservar ? `<span class="resto" data-resto aria-hidden="true">${esc(texto.slice(n))}</span>` : ''}</div>`;

/** El chat sin empezar, igual al que pinta la Consola al montarse: va en la página desde el servidor. */
export function htmlInicial(): string {
  const { SALUDO, INICIOS } = motor().conversacionV2;
  return HTML.replace('data-id="msgs" aria-live="polite">', (x) => x + escribiendoHTML('ia', '', `0:hola:${SALUDO}`, SALUDO, 0, true))
    .replace('data-id="chips">', (x) => x + chipsHTML(INICIOS))
    .replace('aria-label="Mensaje"', (x) => `${x} placeholder="${esc(PLACEHOLDER_INICIAL)}"`)
    .replace('data-id="enviar"', (x) => `${x} disabled`);
}

/* El catálogo se pide al abrir la Consola, por detrás del chat: recién hace falta al recomendar. */
let pedidoCatalogo: Promise<CatalogoConsola> | null = null;

/** Pide el catálogo de ahora. Si falla, el próximo que lo necesite lo vuelve a pedir. */
export function renovarCatalogo(): Promise<CatalogoConsola> {
  const pedido = obrixLecturaApi.obtenerCatalogoConsola().then((r) => {
    if (r.ok) return r.data;
    throw { code: 'sin_catalogo', message: 'No se pudieron cargar los productos. Probá de nuevo en un momento.' };
  });
  pedidoCatalogo = pedido;
  pedido.catch(() => {
    if (pedidoCatalogo === pedido) pedidoCatalogo = null;
  });
  return pedido;
}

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

/** El chat en curso, en memoria (se puede ir a otra pantalla y volver). `persistir` lo copia a la pestaña. */
let guardada: { de: string | null; firma: string; catalogo: CatalogoConsola | null; F: any; escritos: Set<string>; clave: string; enviado: string; pedido: { de: string; ids: number[] } | null } | null = null;

/** Guarda el avance para que sobreviva al registro y a una recarga. Mientras la IA responde queda lo último estable. */
function persistir() {
  const avance = guardada?.F.exportar();
  if (!guardada || !avance) return;
  const { de, firma, clave, enviado, pedido } = guardada;
  guardarChat({ de, firma, clave, enviado, pedido, avance });
}

/**
 * Qué falta para mostrar el chat. Uno sin empezar no espera nada. Uno empezado espera la sesión si tiene dueño
 * (no se le muestra a otro) y, si ya tiene su recomendación, el catálogo (hay que ver si los precios siguen).
 */
export function queEspera(usuario: string | null, sesionLista: boolean, hayCatalogo: boolean): 'sesion' | 'catalogo' | null {
  const enMemoria = guardada && { de: guardada.de, turnos: guardada.F.sesion.turnos, fase: guardada.F.sesion.fase, ocupado: guardada.F.sesion.ocupado };
  const guardado = enMemoria ? null : leerChat();
  const c = enMemoria || (guardado && { de: guardado.de, turnos: guardado.avance.turnos, fase: guardado.avance.fase, ocupado: false });
  if (!c || c.turnos.length <= 1) return null;
  if (c.de !== null && !sesionLista) return 'sesion';
  if (!puedeVerChat(c.de, usuario)) return null;
  return c.fase === 'recomendado' && !c.ocupado && !hayCatalogo ? 'catalogo' : null;
}

/** El chat de `usuario` con este catálogo (null si todavía no llegó): el que está en memoria, el guardado en la pestaña o uno nuevo. */
function obtenerChat(O: any, catalogo: CatalogoConsola | null, usuario: string | null) {
  const firma = catalogo && firmaCatalogo(catalogo);
  if (guardada && !puedeVerChat(guardada.de, usuario)) guardada = null;
  // Sin recomendación hecha, el catálogo no importa: se lee el de ahora al recomendar
  if (guardada && (!firma || guardada.firma === firma || guardada.F.sesion.ocupado || guardada.F.sesion.fase !== 'recomendado')) {
    guardada.de = usuario;
    persistir();
    return guardada;
  }
  let previo = guardada ? { ...guardada, avance: guardada.F.exportar() } : leerChat();
  if (previo && !puedeVerChat(previo.de, usuario)) {
    borrarChat();
    previo = null;
  }
  ultimoEventoLogueado = 0;
  const F = O.flujoV2.crear({
    sample: async () => iaDelServidor,
    locales: catalogo?.locales ?? [],
    cargarLocales: async () => {
      const c = await (pedidoCatalogo ?? renovarCatalogo());
      if (guardada && guardada.F === F) {
        guardada.catalogo = c;
        guardada.firma = firmaCatalogo(c);
      }
      return c.locales;
    },
    alCambiar: (sesion: any) => {
      if (guardada?.F !== F) return; // un chat que ya se dejó atrás
      persistir();
      avisar(sesion);
    },
  });
  const sigue = !!previo?.avance && F.restaurar(previo.avance, !!firma && previo.firma === firma);
  guardada = { de: usuario, firma: firma ?? previo?.firma ?? '', catalogo, F, escritos: new Set(), clave: sigue ? previo!.clave : crypto.randomUUID(), enviado: sigue ? previo!.enviado : '', pedido: (sigue && previo!.pedido) || null };
  if (sigue) {
    // Lo que ya se había leído no se vuelve a "escribir"
    F.sesion.turnos.filter(([r]: any) => r !== 'nota').forEach(([r, x]: any, i: number) => guardada!.escritos.add(`${i}:${r}:${x}`));
    if (F.vista()) guardada.escritos.add(`rec:${F.vista().mensaje}`);
    persistir();
  }
  return guardada;
}

/** Vacía el chat en memoria. El proyecto que ya tuvo su recomendación queda en el historial. */
alPedirChatNuevo(() => {
  if (!guardada) return;
  guardada.clave = crypto.randomUUID();
  guardada.enviado = '';
  guardada.pedido = null;
  guardada.escritos.clear();
  guardada.F.nueva();
});

function firmaCatalogo(c: CatalogoConsola): string {
  return c.locales
    .map((l) => `${l.id}@${l.zona}:` + l.ofertas.map((o) => `${o.id}=${o.precio}/${o.stock}/${o.tipoId}/${(o.avisos ?? []).join('|')}`).join(';'))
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

/** Quién usa la Consola: decide qué pide antes de recomendar (registrarse, o confirmar con su zona). */
export interface CuentaConsola {
  /** false mientras se averigua la sesión y la zona. */
  lista: boolean;
  logueado: boolean;
  /** Id del usuario de la sesión (null sin sesión): el chat es suyo y de nadie más. */
  usuario: string | null;
  /** Zona del perfil (null si todavía no eligió). */
  zona: Zona | null;
  /** Guarda la zona en el perfil. */
  cambiarZona: (zona: Zona) => Promise<boolean>;
  /** Va a otra página sin recargar (el chat sigue en memoria). */
  navegar: (url: string) => void;
  /** Solo para clientes: guarda el proyecto en su historial. Sin esto tampoco se puede pedir. */
  alGuardar?: (proyecto: ProyectoInput) => Promise<boolean>;
}

export interface OpcionesConsola {
  /** Se lee en cada repintado: la sesión y la zona pueden cambiar con la Consola montada (ver repintarConsola). */
  cuenta: () => CuentaConsola;
}

export interface ConsolaMontada {
  /** Ya se sabe quién es: el chat sin dueño pasa a ser suyo, sin volver a montar. false si el chat es de otra persona. */
  adoptar: (usuario: string | null) => boolean;
  desmontar: () => void;
}

/** Vuelve a pintar la Consola montada (por ejemplo, cuando cambia la sesión o la zona del perfil). */
export function repintarConsola() {
  avisar();
}

/** Arma la Consola dentro de `raiz` (o usa la que ya vino del servidor). `catalogo` es null si todavía no llegó: ver `queEspera`. */
export function montarConsola(raiz: HTMLElement, catalogo: CatalogoConsola | null, { cuenta }: OpcionesConsola): ConsolaMontada {
  const O = motor() as any;
  // Avisos de los controles del catálogo, por oferta: la oferta llega igual, con el aviso a la vista
  let avisos: { de: CatalogoConsola | null; mapa: Map<string, string[]> } = { de: null, mapa: new Map() };
  const avisosDe = (it: any): string[] => {
    if (avisos.de !== actual.catalogo)
      avisos = { de: actual.catalogo, mapa: new Map((actual.catalogo?.locales ?? []).flatMap((l) => l.ofertas.filter((o) => o.avisos?.length).map((o) => [o.id, o.avisos!] as [string, string[]]))) };
    return [...new Set<string>((it.lineas ?? []).flatMap((x: any) => avisos.mapa.get(x.ofertaId) ?? []))];
  };
  raiz.classList.add('consola');
  raiz.classList.remove('esperando');
  if (!raiz.firstElementChild) raiz.innerHTML = HTML; // la del servidor se conserva, con lo que ya se haya escrito
  const $ = (id: string) => raiz.querySelector(`[data-id="${id}"]`) as any;
  let vivo = true;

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
  const actual = obtenerChat(O, catalogo, cuenta().usuario);
  const { F, escritos } = actual;
  if (F.sesion.turnos.length <= 1) escritos.clear(); // el saludo se escribe cada vez que se abre un chat sin empezar
  const vistos = new Set<string>(); // lo que ya se pintó en esta vista (para animar solo lo nuevo)
  const sinMovimiento = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let tipeo: { key: string; n: number } | null = null;
  let reloj: ReturnType<typeof setInterval> | null = null;
  let relojKey = '';
  const S = F.sesion;
  let seguir = true; // acompañar lo último que llega, salvo que la persona haya subido a leer
  let altura = 0; // última posición, para saber si subió
  let guardando: Promise<boolean> = Promise.resolve(true); // último guardado del proyecto: el pedido lo espera
  let pidiendo = false;
  let avisoPedido: { de: string; error: string; total: number | null } | null = null; // por qué no se pudo pedir

  /** Al participar, se acompaña lo último y, en la portada, el chat entero queda a la vista (en Proyectos ya lo está). */
  const acompanar = () => {
    // Lo que se estaba escribiendo se completa: no demora el mensaje de la persona
    if (tipeo) escritos.add(tipeo.key);
    tipeo = null;
    detenerTipeo();
    seguir = true;
    if (!raiz.classList.contains('plena')) raiz.scrollIntoView({ block: 'start', behavior: sinMovimiento ? 'auto' : 'smooth' });
  };

  /* ───────── Vista del cliente ───────── */
  // Mismo marcado que RecomendacionGuardada.tsx (el proyecto guardado): si cambia uno, cambia el otro.
  function listaHTML(v: any) {
    const r = resultadoDe(v, S.zona, avisosDe);
    const varios = r.grupos.length > 1;
    return (
      `<div class="resumen"><b>${pesos(r.total)}</b><span>${varios ? `en ${r.grupos.length} locales` : 'en 1 local'}${r.zona ? ` de ${esc(r.zona)}` : ''}</span></div>` +
      r.grupos
        .map(
          (g) =>
            `<section class="local"><h3><span>${esc(g.local)}</span>${varios ? `<b>${pesos(g.items.reduce((t, it) => t + it.subtotal, 0))}</b>` : ''}</h3>${g.direccion ? `<p class="dir">${esc(g.direccion)}</p>` : ''}<ul>` +
            g.items
              .map(
                (it) =>
                  `<li class="li"><div class="que"><b>${esc(it.nombre)}</b><small>${esc(it.producto)}</small></div>` +
                  `<div class="llevas"><span>${esc(it.envases)}</span><small>Necesitás ${num(it.cantidad)} ${esc(it.unidad)}${it.sobra ? ` · sobran ${esc(it.sobra)}` : ''}</small></div>` +
                  `<b class="precio">${pesos(it.subtotal)}</b>` +
                  (it.aviso ? `<p class="rev"><b>Confirmá con el local:</b> ${esc(it.aviso)}</p>` : '') +
                  `</li>`,
              )
              .join('') +
            `</ul></section>`,
        )
        .join('') +
      (r.sinElegir.length ? `<section class="sin"><h3>No incluido</h3><ul>${r.sinElegir.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '')
    );
  }
  /** Lo que se pediría con lo que está a la vista (null si no se puede pedir). */
  function pedible(v: any) {
    const r = resultadoDe(v, S.zona, avisosDe);
    const grupos = cuenta().alGuardar ? gruposPedibles(r) : null;
    return grupos && { de: grupos.map(contenidoDe).join('|'), locales: grupos.length, total: r.total };
  }
  /** Mismo marcado que BotonPedido.tsx (el proyecto guardado): si cambia uno, cambia el otro. */
  function pedidoHTML(v: any): string {
    const p = pedible(v);
    if (!p) return '';
    if (actual.pedido?.de === p.de) return `<div class="pedir"><button class="prim" type="button" data-id="verpedido">${actual.pedido.ids.length > 1 ? 'Ver mis pedidos' : 'Ver mi pedido'}</button></div>`;
    const aviso = avisoPedido?.de === p.de ? avisoPedido : null;
    return `<div class="pedir">${aviso ? `<p role="alert">${esc(aviso.error)}</p>` : ''}<button class="prim" type="button" data-id="pedir"${pidiendo ? ' disabled' : ''}>${pidiendo ? 'Enviando el pedido…' : esc(textoPedir(p.locales, aviso?.total))}</button></div>`;
  }
  async function pedir() {
    const p = F.vista() && pedible(F.vista());
    if (!p || pidiendo) return;
    const { clave } = actual;
    const total = (avisoPedido?.de === p.de ? avisoPedido?.total : null) ?? p.total;
    pidiendo = true;
    avisoPedido = null;
    pintarCliente(); // también guarda el proyecto, si todavía no estaba guardado
    const r = (await guardando) ? await pedidoApi.crear(clave, total) : { ok: false as const, status: 0, error: 'No se pudo guardar tu proyecto. Probá de nuevo.', total: null };
    pidiendo = false;
    if (r.ok) {
      if (actual.clave === clave) {
        actual.pedido = { de: p.de, ids: r.ids };
        persistir();
      }
      if (vivo) cuenta().navegar(rutaPedidos(r.ids));
      return;
    }
    if (r.status === 404) actual.enviado = ''; // no quedó guardado: al repintar se guarda otra vez
    avisoPedido = { de: p.de, error: r.error, total: r.total };
    repintar();
  }

  /** Cada mensaje de la IA se "escribe" una sola vez; mientras se escribe, lo que sigue espera. */
  function pintarCliente() {
    if (continuarTrasRegistro()) return;
    const alAbrir = !vistos.size;
    const vacia = S.turnos.length <= 1 && !S.ocupado;
    const t: string[] = [];
    let bloquear = false;
    const nuevo = (key: string) => {
      const n = !vistos.has(key);
      vistos.add(key);
      return n ? ' nuevo' : '';
    };
    let llegoResultado = false;
    const burbuja = (cls: string, texto: string, key: string, marca = '') => {
      if (bloquear) return;
      const delIA = cls.startsWith('ia');
      if (delIA && !escritos.has(key)) {
        if (sinMovimiento) escritos.add(key);
        else {
          if (!tipeo || tipeo.key !== key) tipeo = { key, n: 0 };
          bloquear = true;
          t.push(escribiendoHTML(cls, marca, key, texto, tipeo.n, vacia));
          iniciarTipeo(key, texto);
          return;
        }
      }
      t.push(`<div class="m ${cls}${nuevo(key)}"${marca}>${esc(texto)}</div>`);
    };
    const bloque = (html: string, key: string) => {
      if (!bloquear) t.push(html.replace('class="m ', `class="m${nuevo(key)} `));
    };
    S.turnos
      .filter(([r]: any) => r !== 'nota')
      .forEach(([r, x]: any, idx: number) => burbuja(r === 'hola' ? 'ia' : r, x, `${idx}:${r}:${x}`));
    if (S.fase === 'confirmar' && !S.ocupado) bloque(tarjetaConfirmar(), 'confirmar');
    const v = F.vista();
    if (v && S.fase === 'recomendado') {
      burbuja('ia', v.mensaje, `rec:${v.mensaje}`, ' data-rec');
      llegoResultado = !bloquear && !vistos.has(`tarjeta:${v.mensaje}`);
      bloque(
        `<div class="m ia tarjeta rec">${v.usada != null ? `<div class="usando"><span>Viendo: <b>${esc(v.altTitulo || 'otra opción')}</b></span><button class="ghost" type="button" data-alt="">Volver a la recomendación</button></div>` : ''}${listaHTML(v)}${pedidoHTML(v)}` +
          (v.alternativas.some((a: any) => a.i !== v.usada) ? '<h3 class="otras">Otras opciones</h3>' : '') +
          v.alternativas
            .filter((a: any) => a.i !== v.usada)
            .map((a: any) => `<div class="alt">${a.titulo ? `<b>${esc(a.titulo)}</b>` : ''}<p>${esc(a.texto)}</p><button class="ghost" type="button" data-alt="${a.i}">Usar esta</button></div>`)
            .join('') +
          `</div>`,
        `tarjeta:${v.mensaje}`,
      );
      if (S.e4.error && !bloquear) t.push(`<div class="m sis">${esc(S.e4.error)}</div>`);
    }
    if (S.ocupado) t.push(`<div class="m ia pensando" role="status"><span class="puntos" aria-hidden="true"><i></i><i></i><i></i></span><span class="etiqueta">${S.fase === 'recomendando' ? 'Buscando la mejor opción…' : 'Pensando…'}</span></div>`);
    $('msgs').innerHTML = t.join('');
    // La recomendación se lee desde el principio; el resto del chat acompaña lo último
    if (llegoResultado) {
      seguir = false;
      $('msgs').scrollTo({ top: $('msgs').querySelector('[data-rec]').offsetTop - 12, behavior: sinMovimiento || alAbrir ? 'auto' : 'smooth' });
    } else if (seguir) $('msgs').scrollTop = $('msgs').scrollHeight;
    raiz.classList.toggle('vacia', vacia);
    const filas = vacia ? 2 : 1;
    if ($('txt').rows !== filas) {
      $('txt').rows = filas;
      $('txt').style.height = '';
    }
    // Sin empezar, los ejemplos están desde el principio, aunque el saludo se siga escribiendo
    const ops = S.ocupado || (bloquear && !vacia) || S.fase !== 'charla' ? [] : S.turnos.length === 1 ? O.conversacionV2.INICIOS : S.estado.opciones || [];
    $('chips').innerHTML = chipsHTML(ops);
    $('txt').placeholder =
      S.fase === 'recomendado' ? '¿Querés otra cosa?' : S.turnos.length <= 1 ? PLACEHOLDER_INICIAL : 'Escribí tu respuesta…';
    $('txt').disabled = S.ocupado;
    $('enviar').disabled = S.ocupado || !$('txt').value.trim();
    $('form').setAttribute('aria-busy', String(S.ocupado));
    if (!S.ocupado && !bloquear && S.fase !== 'confirmar' && document.activeElement === document.body) $('txt').focus({ preventScroll: true });
    if ($('confirmar')) $('confirmar').onclick = confirmar;
    if ($('pedir')) $('pedir').onclick = pedir;
    if ($('verpedido')) $('verpedido').onclick = () => cuenta().navegar(rutaPedidos(actual.pedido!.ids));
    if ($('registrarse')) $('registrarse').onclick = () => cuenta().navegar(`/registro/cliente?callbackUrl=${encodeURIComponent(VOLVER_A_CONSOLA)}`);
    if ($('ingresar')) $('ingresar').onclick = () => cuenta().navegar(`/ingresar?callbackUrl=${encodeURIComponent(VOLVER_A_CONSOLA)}`);
    $('nueva').hidden = S.turnos.length <= 1;
    $('nueva').disabled = S.ocupado;
    $('nueva').textContent = S.fase === 'recomendado' ? 'Nuevo proyecto' : 'Empezar de nuevo';
    guardarSiHayResultado();
  }

  /** Quien se acaba de registrar ya eligió su zona y pidió la recomendación: se la da sin preguntar otra vez. */
  function continuarTrasRegistro(): boolean {
    const { lista, logueado, zona } = cuenta();
    if (!hayQueContinuar() || !lista || !logueado || S.ocupado) return false;
    olvidarContinuar();
    if (S.fase !== 'confirmar' || !zona) return false;
    F.confirmar(zona, S.preferencia);
    return true;
  }

  /** La lista que arma el código (no lo que escribió la IA), para revisarla antes de buscar. */
  function previaHTML(): string {
    const { items, afuera } = F.previa() as { items: { nombre: string; cantidad: number; unidad: string; estimada: boolean }[]; afuera: { nombre: string; motivo: string }[] };
    return (
      `<ul class="previa">${items.map((x) => `<li><span>${esc(x.nombre)}</span><b>${x.estimada ? 'aprox. ' : ''}${num(x.cantidad)} ${esc(x.unidad)}</b></li>`).join('')}</ul>` +
      (afuera.length ? `<section class="sin"><h3>No incluido</h3><ul>${afuera.map((x) => `<li>${esc(x.nombre)} (${esc(x.motivo)})</li>`).join('')}</ul></section>` : '') +
      `<p class="nota">¿Falta o sobra algo? Escribilo abajo y la corrijo.</p>`
    );
  }

  /** Antes de recomendar: sin sesión pide registrarse (o ingresar); con sesión pide confirmar con la zona del perfil. */
  function tarjetaConfirmar(): string {
    const error = S.e4.error ? `<p role="alert" style="color:var(--bad)">${esc(S.e4.error)} Podés probar otra vez, elegir otra zona o escribir abajo para cambiar la lista.</p>` : '';
    if (!cuenta().lista) return `<div class="m ia tarjeta"><h3>Ya tengo tu lista.</h3><p class="nota">Un momento…</p></div>`;
    if (!cuenta().logueado)
      return `<div class="m ia tarjeta"><h3>Ya tengo tu lista.</h3>${previaHTML()}
        <p>Para recomendarte dónde comprar, creá tu cuenta gratis o ingresá. Tu conversación no se pierde.</p>
        <div class="acciones"><button class="prim" type="button" data-id="registrarse">Crear cuenta</button><button class="ghost" type="button" data-id="ingresar">Ya tengo cuenta</button></div></div>`;
    const zona = cuenta().zona ?? (esZona(S.zona) ? S.zona : null);
    return `<div class="m ia tarjeta"><h3>Ya tengo tu lista.</h3>${previaHTML()}<p>¿Te recomiendo dónde comprar? Busco solo en locales de tu zona.</p>${error}
        <label class="campo">Tu zona<select data-id="zona"><option value="">Elegí tu zona…</option>${ZONAS.map((z) => `<option${z === zona ? ' selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
        <p class="nota">${cuenta().zona ? 'Es la zona de tu perfil. Si la cambiás, la actualizamos.' : 'Todavía no tenés zona: la guardamos en tu perfil.'}</p>
        <label class="campo">¿Algo que prefieras? (opcional)<input data-id="pref" placeholder="todo en un lugar, lo más barato, no tengo auto…" value="${esc(S.preferencia)}"></label>
        <p data-id="uerr" style="color:var(--bad);margin:8px 0 0"></p>
        <div style="margin-top:10px"><button class="prim" type="button" data-id="confirmar">Recomendarme</button></div></div>`;
  }

  async function confirmar() {
    const zona = $('zona').value,
      pref = $('pref').value;
    if (!esZona(zona)) {
      $('uerr').textContent = 'Elegí tu zona.';
      return;
    }
    if (zona !== cuenta().zona) {
      $('confirmar').disabled = true;
      const ok = await cuenta().cambiarZona(zona).catch(() => false);
      if (!ok) {
        if (vivo) {
          $('confirmar').disabled = false;
          $('uerr').textContent = 'No se pudo guardar tu zona. Probá de nuevo.';
        }
        return;
      }
    }
    acompanar();
    F.confirmar(zona, pref);
  }

  /** Guarda el proyecto cuando hay recomendación; si cambia (otra opción, otro pedido), lo actualiza. */
  function guardarSiHayResultado() {
    const { alGuardar } = cuenta();
    if (!alGuardar || S.fase !== 'recomendado' || S.ocupado) return;
    const v = F.vista();
    if (!v) return;
    const titulo = String(S.estado.trabajo || '').trim().slice(0, 120);
    const proyecto: ProyectoInput = {
      clave: actual.clave,
      ...(titulo ? { titulo } : {}),
      turnos: [
        ...S.turnos.filter(([r]: any) => r !== 'nota').map(([r, x]: any) => ({ rol: r, texto: String(x).slice(0, 4000) })),
        { rol: 'ia' as const, texto: String(v.mensaje).slice(0, 4000) },
      ].slice(-100),
      resultado: resultadoDe(v, S.zona, avisosDe),
    };
    const huella = JSON.stringify(proyecto);
    if (huella === actual.enviado) return;
    actual.enviado = huella;
    persistir();
    guardando = alGuardar(proyecto).catch(() => false);
    guardando.then((ok) => { if (!ok) actual.enviado = ''; });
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
        const resto = el.querySelector('[data-resto]'); // el saludo ocupa su lugar desde el principio
        if (resto) resto.textContent = texto.slice(tipeo.n);
        if (seguir) $('msgs').scrollTop = $('msgs').scrollHeight;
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
    acompanar();
    F.enviar(t);
  });
  const ajustarAlto = () => {
    // En la portada sin empezar el cuadro no crece: el texto largo se desplaza adentro
    const fijo = raiz.classList.contains('vacia') && !raiz.classList.contains('plena');
    $('txt').style.height = fijo ? '' : 'auto';
    if (!fijo) $('txt').style.height = Math.min($('txt').scrollHeight, 160) + 'px';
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
    if (!b) return;
    acompanar();
    F.enviar(b.textContent);
  });
  // Dos toques: el primero pregunta, para no perder una charla a medias sin querer
  $('nueva').addEventListener('click', () => {
    const b = $('nueva');
    if (S.fase !== 'recomendado' && b.textContent !== '¿Borrar este chat?') {
      b.textContent = '¿Borrar este chat?';
      return;
    }
    pedirChatNuevo();
  });
  $('msgs').addEventListener(
    'scroll',
    () => {
      const m = $('msgs');
      if (m.scrollHeight - m.scrollTop - m.clientHeight < 40) seguir = true;
      else if (m.scrollTop < altura) seguir = false;
      altura = m.scrollTop;
    },
    { passive: true },
  );
  $('msgs').addEventListener('click', (ev: any) => {
    const b = ev.target.closest('[data-alt]');
    if (b) F.usarAlternativa(b.dataset.alt === '' ? null : b.dataset.alt);
  });
  avisar = repintar;
  pintarCliente();
  return {
    adoptar(usuario) {
      if (!puedeVerChat(actual.de, usuario)) return false;
      if (actual.de !== usuario) {
        actual.de = usuario;
        if (guardada === actual && S.turnos.length > 1) persistir();
      }
      return true;
    },
    desmontar() {
      vivo = false;
      detenerTipeo();
      if (avisar === repintar) avisar = () => {};
      raiz.innerHTML = '';
    },
  };
}
