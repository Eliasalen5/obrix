import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resultadoDe } from '@/components/obrix/consola/resultado';
import { gruposPedibles } from '@/lib/pedidos/pedible';
import { resultadoSchema } from '@/lib/validators/proyecto';
import { leerArchivo } from '@/lib/obrix/cliente/excel';
import { obtenerDatos, reiniciarParaPruebas } from './almacen-memoria';
import * as api from '@/lib/obrix/servidor/api';
import { crearDatosSemilla } from '@/lib/obrix/semilla';
import { motor, tamanioEnBase } from '@/lib/obrix/motor';
import { catalogoParaConsola } from '@/lib/obrix/dominio/consola';
import { leerStock, proponerMapeo, validarFilas } from '@/lib/obrix/dominio/importacion';
import { proponerTipo } from '@/lib/obrix/dominio/tipificar';
import { esZona } from '@/lib/zonas';

vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria'));

describe('formato unificado con la Consola', () => {
  const datos = crearDatosSemilla();
  const catalogo = catalogoParaConsola(datos);

  it('cada tipo de la Consola tiene una categoría del último nivel', () => {
    expect(datos.tipos).toHaveLength(Object.keys(motor().taxonomia.TIPOS).length);
    for (const t of datos.tipos) expect(datos.categorias.find((c) => c.id === t.categoriaId)?.nivel).toBe(3);
  });

  it('el adaptador arma los 11 locales con su zona y explica lo que deja afuera', () => {
    expect(catalogo.locales).toHaveLength(11);
    expect(catalogo.locales.every((l) => esZona(l.zona))).toBe(true);
    expect(catalogo.resumen.every((r) => r.zona)).toBe(true);
    for (const l of catalogo.locales)
      for (const o of l.ofertas) {
        expect(datos.tipos.some((t) => t.id === o.tipoId)).toBe(true);
        expect(o.precio).toBeGreaterThan(0);
        expect(tamanioEnBase(o.tipoId, o.cantidad, { u: 'C62', kg: 'KGM', g: 'GRM', L: 'LTR', mL: 'MLT', 'm³': 'MTQ', m: 'MTR', cm: 'CMT', mm: 'MMT', 'm²': 'MTK' }[o.unidad]!)).toBeGreaterThan(0);
      }
    expect(catalogo.excluidas.every((e) => e.detalle.length > 0)).toBe(true);
    // Lo que no está revisado no le llega a la Consola
    expect(catalogo.excluidas.some((e) => e.motivo === 'sin_revisar')).toBe(true);
    // Las listas del panel no dicen stock: se aceptan con aviso
    const tornillo = catalogo.resumen.find((r) => r.nombre === 'Ferretería El Tornillo')!;
    expect(tornillo.incluidas).toBeGreaterThan(20);
    expect(tornillo.sinStockConfirmado).toBe(tornillo.incluidas);
  });

  it('lo que se vende por pieza le llega en la unidad del tipo', () => {
    const hierro = catalogo.locales[0].ofertas.find((o) => o.tipoId === 'hierro_8')!;
    expect(hierro).toMatchObject({ cantidad: 12, unidad: 'm' });
    expect(tamanioEnBase('placa_yeso', 1, 'C62')).toBeCloseTo(2.88);
    expect(tamanioEnBase('cinta_papel', 1, 'C62', 'Cinta de enmascarar 24 mm x 40 m')).toBe(40);
  });

  it('propone el tipo con la confianza del normalizador', () => {
    expect(proponerTipo(datos, 'CEMENTO LOMA NEGRA X 50 KG')).toMatchObject({ tipoId: 'cemento_portland', confianza: 'alta' });
    expect(proponerTipo(datos, 'Pincel N° 30 El Galgo').tipoId).toBe('pincel');
    expect(proponerTipo(datos, 'cosa rara sin nombre').tipoId).toBeNull();
  });

  it('la etapa 3 lee los atributos del catálogo además del nombre', () => {
    const O = motor();
    const sinMedida = { id: 'x', tipoId: 'tarugo_8', nombre: 'Tarugo nylon con tope', marca: 'Fischer', cantidad: 100, unidad: 'u', precio: 1, stock: true };
    expect(O.productosV2.leerOferta(sinMedida, 'tarugo_8').medidas.largo).toBeUndefined();
    const conMedida = { ...sinMedida, atributos: { diametro_mm: 8 } };
    expect(O.productosV2.leerOferta(conMedida, 'tarugo_8').medidas.largo.valor).toBe(8);
  });

  it('la Consola encuentra el látex de varios locales y marca el stock sin confirmar', () => {
    const O = motor();
    const r = O.productosV2.buscar(
      [{ nombre: 'Látex interior', tipoId: 'latex_interior', cantidad: 20, unidad: 'L', estado: 'fija' }],
      catalogo.locales,
    );
    const locales = new Set<string>();
    for (const p of r.necesidades[0].productos) for (const l of p.locales) locales.add(l.localId);
    expect(locales.size).toBeGreaterThanOrEqual(3);
    expect(r.necesidades[0].productos.some((p: { locales: Array<{ stockSinConfirmar: boolean }> }) => p.locales.some((l) => l.stockSinConfirmar))).toBe(true);
  });
});

describe('la recomendación espera la confirmación y usa solo la zona del cliente', () => {
  const catalogo = catalogoParaConsola(crearDatosSemilla());
  const conLista = () => {
    const f = motor().flujoV2.crear({ sample: async () => null, locales: catalogo.locales });
    f.cargarEjemplo('cuarto');
    return f;
  };

  it('con la lista cerrada no recomienda solo: queda esperando la confirmación', () => {
    const f = conLista();
    expect(f.sesion.fase).toBe('confirmar');
    expect(f.sesion.e4.resp).toBeNull();
  });

  it('al confirmar con una zona, solo entran los locales de esa zona', async () => {
    const f = conLista();
    const deCaba = new Set(catalogo.locales.filter((l) => l.zona === 'CABA').map((l) => l.id));
    expect(deCaba.size).toBeGreaterThan(0);
    expect(deCaba.size).toBeLessThan(catalogo.locales.length);
    await f.confirmar('CABA', 'todo en un lugar');
    expect(f.sesion.zona).toBe('CABA');
    expect(f.sesion.e3.locales.length).toBeGreaterThan(0);
    expect(f.sesion.e3.locales.every((l: { localId: string }) => deCaba.has(l.localId))).toBe(true);
    // Sin IA no hay recomendación: queda para reintentar con la misma zona
    expect(f.sesion.fase).toBe('confirmar');
    expect(f.sesion.e4.error).toBeTruthy();
  });

  it('una zona sin locales lo dice y no recomienda nada', async () => {
    const f = conLista();
    await f.confirmar('Baradero');
    expect(f.sesion.e3.locales).toHaveLength(0);
    expect(f.sesion.fase).toBe('confirmar'); // puede elegir otra zona
    expect(f.sesion.e4.error).toMatch(/Baradero/);
  });

  it('sin zona no hay confirmación', async () => {
    const f = conLista();
    await f.confirmar('');
    expect(f.sesion.fase).toBe('confirmar');
    expect(f.sesion.zona).toBe('');
  });

  it('el asistente de la recomendación no habla de distancias', () => {
    const O = motor();
    expect(O.eleccionV2.CRITERIO.join(' ')).not.toMatch(/distancia|cerca/i);
    expect(O.cubrir.distanciaKm).toBeUndefined();
  });
});

describe('el chat se puede dejar y retomar (registro, ingreso, recarga)', () => {
  const { locales } = catalogoParaConsola(crearDatosSemilla());
  const O = motor();
  // La IA de la etapa 4: elige la primera opción de cada necesidad
  const ia = {
    json: async (prompt: string) => {
      const d = JSON.parse(prompt.split('DATOS:\n')[1].split('\n\nRespondé')[0]);
      return {
        eleccion: d.necesidades.filter((n: any) => n.opciones.length).map((n: any) => ({ necesidad: n.id, opcion: n.opciones[0].id })),
        sinElegir: [],
        mensaje: 'Te conviene esto: {total}.',
        alternativas: [],
      };
    },
  };
  const nuevo = (ls = locales) => O.flujoV2.crear({ sample: async () => ia, locales: ls });
  /** Un chat propio (no de ejemplo) con la lista cerrada, como el de alguien sin cuenta. */
  const listaCerrada = () => {
    const ej = nuevo();
    ej.cargarEjemplo('cuarto');
    ej.sesion.ejemplo = false;
    return JSON.parse(JSON.stringify(ej.exportar()));
  };

  it('vuelve a la lista cerrada con los mismos mensajes y de ahí llega a la recomendación', async () => {
    const avance = listaCerrada();
    const f = nuevo();
    expect(f.restaurar(avance, true)).toBe(true);
    expect(f.sesion.turnos).toEqual(avance.turnos);
    expect(f.sesion.fase).toBe('confirmar');
    await f.confirmar('CABA');
    expect(f.sesion.fase).toBe('recomendado');
    expect(f.vista().lista.total).toBeGreaterThan(0);
  });

  it('el catálogo puede llegar después: se carga al recomendar y, si falla, se puede probar de nuevo', async () => {
    let falla = true;
    const cargarLocales = vi.fn(async () => {
      if (falla) throw { code: 'sin_catalogo', message: 'No se pudieron cargar los productos.' };
      return locales;
    });
    const f = O.flujoV2.crear({ sample: async () => ia, cargarLocales });
    f.restaurar(listaCerrada(), false);
    expect(cargarLocales).not.toHaveBeenCalled();
    await f.confirmar('CABA');
    expect(f.sesion.fase).toBe('confirmar');
    expect(f.sesion.ocupado).toBe(false);
    expect(f.sesion.turnos.at(-1)).toEqual(['sis', 'No se pudieron cargar los productos.']);
    falla = false;
    await f.confirmar('CABA');
    expect(f.sesion.fase).toBe('recomendado');
    expect(f.vista().lista.total).toBeGreaterThan(0);
  });

  it('una recomendación hecha vuelve igual; si el catálogo cambió, conserva la lista y se confirma de nuevo', async () => {
    const f = nuevo();
    f.restaurar(listaCerrada(), true);
    await f.confirmar('CABA');
    const avance = JSON.parse(JSON.stringify(f.exportar()));

    const igual = nuevo();
    expect(igual.restaurar(avance, true)).toBe(true);
    expect(igual.vista()).toEqual(f.vista());

    const cambio = nuevo(locales.map((l) => ({ ...l, ofertas: l.ofertas.map((o) => ({ ...o, precio: o.precio * 2 })) })));
    expect(cambio.restaurar(avance, false)).toBe(true);
    expect(cambio.sesion.fase).toBe('confirmar');
    expect(cambio.vista()).toBeNull();
    expect(cambio.sesion.turnos).toEqual(avance.turnos);
  });

  it('una alternativa igual a lo elegido se descarta sin perder la recomendación', async () => {
    const repetida = {
      json: async (prompt: string) => {
        const r = await ia.json(prompt);
        return { ...r, alternativas: [{ titulo: 'Otra', texto: 'Es lo mismo.', cambios: [r.eleccion[0]] }] };
      },
    };
    const f = O.flujoV2.crear({ sample: async () => repetida, locales });
    f.restaurar(listaCerrada(), true);
    await f.confirmar('CABA');
    expect(f.sesion.e4.error).toBe('');
    expect(f.sesion.fase).toBe('recomendado');
    expect(f.vista().alternativas).toEqual([]);
  });

  it('lo que se guarda es lo que se ve, y el servidor lo acepta', async () => {
    const f = nuevo();
    f.restaurar(listaCerrada(), true);
    await f.confirmar('CABA');
    const v = f.vista();
    const r = resultadoDe(v, 'CABA', () => ['Falta color.']);
    expect(resultadoSchema.parse(r)).toEqual(r);
    expect(r.total).toBe(v.lista.total);
    expect(r.grupos.flatMap((g) => g.items)).toHaveLength(v.lista.grupos.flatMap((g: any) => g.items).length);
    expect(r.grupos[0].items[0].aviso).toMatch(/Falta color\.$/);
    // Alcanza para armar el pedido: el local y las ofertas son los de la base
    const grupos = gruposPedibles(r)!;
    expect(grupos.map((g) => `local-${g.localId}`)).toEqual(v.lista.grupos.map((g: any) => g.localId));
    expect(grupos[0].items[0].lineas).toEqual(v.lista.grupos[0].items[0].lineas.map((l: any) => ({ ofertaId: Number(l.ofertaId.replace('oferta-', '')), packs: l.packs })));
  });

  it('empezar otro chat mientras la IA responde no mezcla la respuesta vieja', async () => {
    let responder: (x: unknown) => void = () => {};
    const f = O.flujoV2.crear({ sample: async () => ({ json: () => new Promise((ok) => (responder = ok)) }), locales });
    const espera = f.enviar('Quiero pintar');
    await new Promise((ok) => setTimeout(ok));
    f.nueva();
    responder({ mensaje: 'Tarde' });
    await espera;
    expect(f.sesion.turnos).toHaveLength(1);
    expect(f.sesion.ocupado).toBe(false);
  });

  it('una charla a medias vuelve como charla; mientras la IA responde no se exporta', () => {
    const f = nuevo();
    f.sesion.turnos.push(['cli', 'quiero pintar'], ['ia', '¿Cuánto mide?']);
    const avance = f.exportar();
    const g = nuevo();
    expect(g.restaurar(avance, true)).toBe(true);
    expect(g.sesion.fase).toBe('charla');
    expect(g.sesion.turnos).toHaveLength(3);
    g.sesion.ocupado = true;
    expect(g.exportar()).toBeNull();
  });

  it('algo guardado que no se entiende no rompe: arranca un chat nuevo', () => {
    for (const malo of [null, {}, { turnos: 'x', estado: {} }, { turnos: [['cli', 'a']], estado: {}, fase: 'confirmar' }]) {
      const f = nuevo();
      expect(f.restaurar(malo, true)).toBe(false);
      expect(f.sesion.fase).toBe('charla');
      expect(f.sesion.turnos).toHaveLength(1);
    }
  });
});

describe('la lista de lo que el cliente necesita no se pierde si la IA contesta incompleto', () => {
  const O = motor();
  const el = (nombre: string, estado: string, mas = {}) => ({ nombre, clase: 'material', estado, motivo: estado === 'descartado' ? 'ya lo tiene' : 'para pintar', cantidad: { modo: 'fija', valor: 2, unidad: 'u' }, ...mas });
  const lista = [el('Látex interior', 'confirmado'), el('Enduido', 'confirmado'), el('Rodillo', 'descartado')];
  const inicio = { mensaje: '¿Está bien la lista?', trabajo: 'pintar un cuarto', datos: { ambiente: 'cuarto' }, elementos: lista };
  /** Manda un mensaje por cada grupo de respuestas; una respuesta que es Error hace fallar el pedido. */
  const charla = async (...respuestas: any[]) => {
    const prompts: string[] = [];
    const json = async (p: string) => {
      const r = respuestas[prompts.push(p) - 1];
      if (r === undefined) throw new Error('pedido de más a la IA');
      if (r instanceof Error) throw r;
      return r;
    };
    const f = O.flujoV2.crear({ sample: async () => ({ json }), locales: [] });
    await f.enviar('quiero pintar un cuarto');
    await f.enviar('sí, está bien');
    const s = O.conversacionV2.salida(f.sesion.estado);
    return { f, prompts, s, necesita: s.necesidades.map((x: any) => x.nombre), no: s.descartados.map((x: any) => x.nombre) };
  };

  it('completa: un pedido por mensaje, y cada elemento lleva su id al próximo prompt', async () => {
    const r = await charla(inicio, { ...inicio, cerrado: true });
    expect(r.prompts).toHaveLength(2);
    expect(r.prompts[1]).toContain('"id":"e1","nombre":"Látex interior"');
    expect(r.necesita).toEqual(['Látex interior', 'Enduido']);
    expect(r.no).toEqual(['Rodillo']);
    expect(r.f.sesion.fase).toBe('confirmar');
  });

  it('a mitad de la charla, lo omitido (también lo descartado) sigue como estaba', async () => {
    const r = await charla(inicio, { mensaje: '¿Algo más?', elementos: [{ nombre: 'Látex interior', nota: 'blanco' }, el('Lija', 'propuesto')] });
    expect(r.prompts).toHaveLength(2);
    expect(r.necesita).toEqual(['Látex interior', 'Enduido']);
    expect(r.s.necesidades[0]).toMatchObject({ nota: 'blanco', cantidad: { modo: 'fija', valor: 2 } });
    expect(r.no).toEqual(['Rodillo']);
    expect(r.s).toMatchObject({ trabajo: 'pintar un cuarto', datos: { ambiente: 'cuarto' } });
  });

  it('dice que cerró sin mandar la lista: se la vuelve a pedir y sigue', async () => {
    for (const mala of [{ mensaje: 'Listo', cerrado: true }, { mensaje: 'Listo', elementos: [], cerrado: true }, { mensaje: 'Listo', materiales: lista, cerrado: true }]) {
      const r = await charla(inicio, mala, { ...inicio, mensaje: 'Listo', cerrado: true });
      expect(r.prompts[2]).toContain('CORRECCIÓN');
      expect(r.necesita).toEqual(['Látex interior', 'Enduido']);
      expect(r.f.sesion.fase).toBe('confirmar');
    }
  });

  it('si insiste sin lista, avisa, no cierra y conserva lo que había', async () => {
    const mala = { mensaje: 'Listo', cerrado: true };
    for (const segunda of [mala, new Error('caída')]) {
      const r = await charla(inicio, mala, segunda);
      expect(r.f.sesion.turnos.at(-1)[0]).toBe('sis');
      expect(r.f.sesion.fase).toBe('charla');
      expect(r.f.sesion.ocupado).toBe(false);
      expect(r.necesita).toEqual(['Látex interior', 'Enduido']);
      expect(r.no).toEqual(['Rodillo']);
    }
  });

  it('cierra con una lista parcial: pide lo que falta y, si no llega, no pierde materiales', async () => {
    const parcial = { mensaje: 'Listo', elementos: [lista[0]], cerrado: true };
    for (const segunda of [parcial, new Error('caída')]) {
      const r = await charla(inicio, parcial, segunda);
      expect(r.prompts[2]).toContain('faltan: Enduido, Rodillo');
      expect(r.necesita).toEqual(['Látex interior', 'Enduido']);
      expect(r.no).toEqual(['Rodillo']);
      expect(r.f.sesion.fase).toBe('confirmar');
    }
  });

  it('una propuesta omitida al cerrar no se da por aceptada ni traba la lista', async () => {
    const parcial = { ...inicio, cerrado: true };
    const r = await charla({ ...inicio, elementos: [...lista, el('Lija', 'propuesto')] }, parcial, parcial);
    expect(r.necesita).not.toContain('Lija');
    expect(r.s.descartados).toContainEqual({ nombre: 'Lija', motivo: 'quedó sin confirmar' });
    expect(r.f.sesion.fase).toBe('confirmar');
  });

  it('un cambio de nombre con el mismo id no duplica; un id reusado para otra cosa no pisa', () => {
    const antes = O.conversacionV2.limpiar(O.conversacionV2.unir({ elementos: lista }).respuesta);
    const nombres = (elementos: any[]) => O.conversacionV2.unir({ elementos }, antes).respuesta.elementos.map((e: any) => `${e.id} ${e.nombre}`);
    expect(nombres([{ id: 'e3', nombre: 'Rodillo de lana 22 cm' }])).toEqual(['e1 Látex interior', 'e2 Enduido', 'e3 Rodillo de lana 22 cm']);
    expect(nombres([{ id: 'e1', nombre: 'enduidos' }])).toEqual(['e1 Látex interior', 'e2 enduidos', 'e3 Rodillo']);
    expect(nombres([{ id: 'e1', nombre: 'Lija' }])).toEqual(['e1 Látex interior', 'e2 Enduido', 'e3 Rodillo', 'e4 Lija']);
  });

  it('el saludo sin elementos es normal: no se vuelve a pedir nada', async () => {
    const r = await charla({ mensaje: '¿Qué querés pintar?', elementos: [] }, { mensaje: '¿Interior?', elementos: [] });
    expect(r.prompts).toHaveLength(2);
    expect(r.f.sesion.fase).toBe('charla');
  });
});

describe('una obra lleva todos sus materiales aunque la IA solo los nombre', () => {
  const O = motor();
  const { locales } = catalogoParaConsola(crearDatosSemilla());
  const MAMPOSTERIA = ['Ladrillo común', 'Ladrillo refractario', 'Mortero refractario', 'Cemento portland', 'Cal hidráulica', 'Arena gruesa'];
  const datos = { frente_m: 1.2, mesada: false };
  const obra = { calculo: 'parrilla', datos };
  const fija = (nombre: string, estado = 'confirmado', mas = {}) => ({ nombre, clase: 'material', estado, cantidad: { modo: 'fija', valor: 1, unidad: 'u' }, ...mas });
  const calc = (nombre: string, material: string | null, estado = 'confirmado', d: object = datos) => ({ nombre, clase: 'material', estado, cantidad: { modo: 'calcular', calculo: 'parrilla', material, datos: d, faltan: [] } });
  const piezas = [fija('Parrilla de hierro'), fija('Brasero')];
  const kit = fija('Kit de herramientas de albañilería');
  const PROPONE = 'Te propongo sumar una parrilla de hierro y un brasero, además de las herramientas básicas de albañilería (balde, cuchara, nivel) por si no las tenés.';
  const r = (elementos: any[], mas = {}) => ({ mensaje: 'Listo', intencion: 'trabajo_completo', trabajo: 'hacer una parrilla', elementos, cerrado: true, ...mas });
  /** La charla real: dos mensajes del cliente. La última respuesta se repite si la IA insiste. */
  const charla = async (respuestas: any[], primero = 'necesito hacer una parrilla en mi patio') => {
    const prompts: string[] = [];
    const json = async (p: string) => {
      if (!p.startsWith('Sos el asistente que cierra')) return respuestas[Math.min(prompts.push(p), respuestas.length) - 1];
      const d = JSON.parse(p.split('DATOS:\n')[1].split('\n\nRespondé')[0]);
      // La IA de la etapa 4 no dice nada de lo que no encontró
      return { eleccion: d.necesidades.filter((n: any) => n.opciones.length).map((n: any) => ({ necesidad: n.id, opcion: n.opciones[0].id })), sinElegir: [], mensaje: 'Te conviene esto.', alternativas: [] };
    };
    const f = O.flujoV2.crear({ sample: async () => ({ json }), locales });
    await f.enviar(primero);
    if (f.sesion.fase === 'charla') await f.enviar('1,20 m de frente, sin mesada. Agregá todo');
    return { f, prompts, previa: () => f.previa().items.map((x: any) => x.nombre) };
  };
  const inicio = { mensaje: PROPONE, intencion: 'trabajo_completo', trabajo: 'hacer una parrilla', elementos: [], cerrado: false };

  it('con la obra anotada, el código agrega cada material con su cuenta y separa el kit', async () => {
    const { f, previa } = await charla([inicio, r([...piezas, kit], { obras: [obra] })]);
    expect(previa()).toEqual(['Parrilla de hierro', 'Brasero', 'Balde', 'Cuchara', 'Nivel', ...MAMPOSTERIA]);
    expect(f.previa().items.find((x: any) => x.nombre === 'Ladrillo común').cantidad).toBeGreaterThanOrEqual(276);
    expect(f.previa().afuera).toEqual([]);
    await f.confirmar('CABA');
    const v = f.vista();
    const comprados = v.lista.grupos.flatMap((g: any) => g.items.map((x: any) => x.nombre));
    expect(comprados).toEqual(expect.arrayContaining(['Ladrillo común', 'Cemento portland', 'Cal hidráulica', 'Arena gruesa', 'Parrilla de hierro', 'Nivel']));
    // Todo lo de la lista está comprado o en "No incluido", aunque la IA no lo haya dicho
    expect([...comprados, ...v.sinElegir.map((x: any) => x.nombre)].sort()).toEqual([...previa()].sort());
    expect(v.sinElegir.every((x: any) => x.motivo)).toBe(true);
  });

  it('un elemento general ("materiales de construcción") se reemplaza por los materiales', async () => {
    for (const material of [null, 'hierro_parrilla']) for (const intencion of ['trabajo_completo', 'sin_definir']) {
      const { previa } = await charla([inicio, r([calc('Materiales de construcción', material), ...piezas], { intencion })]);
      expect(previa()).toEqual(['Parrilla de hierro', 'Brasero', ...MAMPOSTERIA]);
    }
  });

  it('si la IA solo los nombra, se le vuelve a pedir la obra', async () => {
    const { prompts, previa } = await charla([inicio, r(piezas), r(piezas, { obras: [obra] })]);
    expect(prompts).toHaveLength(3);
    expect(prompts[2]).toContain('no está en "obras"');
    expect(previa()).toEqual(expect.arrayContaining(MAMPOSTERIA));
  });

  it('propuestos y omitidos al cerrar: los de la obra van, no se descartan', async () => {
    const mamposteria = [calc('Ladrillos', 'ladrillo_comun_parrilla', 'propuesto'), calc('Cemento', 'cemento_parrilla', 'propuesto')];
    const { previa } = await charla([{ ...inicio, elementos: mamposteria }, r(piezas)]);
    expect(previa()).toEqual(['Ladrillos', 'Cemento', 'Ladrillo refractario', 'Mortero refractario', 'Cal hidráulica', 'Arena gruesa', 'Parrilla de hierro', 'Brasero']);
  });

  it('respeta lo que el cliente ya tiene o pidió con su cantidad, y no duplica nombres parecidos', async () => {
    const { f, previa } = await charla([inicio, r([fija('Arena', 'descartado', { motivo: 'ya lo tiene' }), fija('Cemento', 'confirmado', { cantidad: { modo: 'fija', valor: 2, unidad: 'bolsas' } }), fija('Ladrillos refractarios')], { obras: [obra] })]);
    expect(previa()).toEqual(['Cemento', 'Ladrillos refractarios', 'Ladrillo común', 'Mortero refractario', 'Cal hidráulica']);
    expect(f.previa().items[0]).toMatchObject({ cantidad: 2, unidad: 'bolsas' });
    expect(f.previa().items[1].cantidad).toBeGreaterThanOrEqual(48);
  });

  it('no agrega una obra que el cliente no pidió', async () => {
    const compra = await charla([r([fija('Parrilla de hierro')], { trabajo: 'comprar parrilla' })], 'quiero comprar una parrilla de hierro');
    expect(compra.prompts).toHaveLength(1);
    expect(compra.previa()).toEqual(['Parrilla de hierro']);
    const parte = await charla([r([calc('Cal', 'cal_parrilla')], { intencion: 'parte_de_un_trabajo' })], 'necesito la cal para hacer una parrilla');
    expect(parte.prompts).toHaveLength(1);
    expect(parte.previa()).toEqual(['Cal']);
    const desiste = await charla([{ ...inicio, obras: [obra] }, r(piezas.slice(0, 1), { obras: [{ ...obra, descartada: true }], elementos: [fija('Parrilla de hierro'), ...MAMPOSTERIA.map((x) => fija(x, 'descartado'))] })]);
    expect(desiste.previa()).toEqual(['Parrilla de hierro']);
  });

  it('si falta un dato de la obra lo pregunta; si no aparece, lo dice en "No incluido"', async () => {
    const { f, prompts } = await charla([inicio, r(piezas, { obras: [{ calculo: 'parrilla', datos: { mesada: false } }] })]);
    expect(prompts.at(-1)).toContain('para calcular faltan: frente de la parrilla en metros');
    expect(f.previa().afuera).toEqual([{ nombre: 'Materiales de parrilla', motivo: 'falta saber frente de la parrilla en metros' }]);
  });

  it('al cerrar, el mensaje lo pone el código: no promete contacto ni pedido, y conserva los avisos de seguridad', async () => {
    const mensaje = '¡Buenísimo! Ya quedó registrado tu pedido. La conexión de gas la hace un gasista matriculado. En breve te vamos a estar contactando.';
    const { f } = await charla([inicio, r(piezas, { obras: [obra], mensaje })]);
    expect(f.sesion.turnos.at(-1)).toEqual(['ia', '¡Listo! Esta es tu lista. Revisala y, si está bien, te digo dónde comprar. La conexión de gas la hace un gasista matriculado.']);
    expect(f.sesion.turnos.filter(([rol]: any) => rol === 'ia')).toHaveLength(2);
  });

  it('si cierra pero falta un dato, el cliente ve solo la pregunta', async () => {
    const sinFrente = { calculo: 'parrilla', datos: { mesada: false } };
    const { f } = await charla([inicio, r(piezas, { obras: [sinFrente], mensaje: 'Ya quedó registrado.' }), r(piezas, { obras: [sinFrente], mensaje: '¿Cuánto tiene de frente?', cerrado: false })]);
    expect(f.sesion.fase).toBe('charla');
    expect(f.sesion.turnos.filter(([rol]: any) => rol === 'ia').map(([, x]: any) => x)).toEqual([PROPONE, '¿Cuánto tiene de frente?']);
  });

  it('la mesada agrega sus materiales y sacarla los saca', () => {
    const C = O.conversacionV2;
    const con = C.armar({ elementos: [], obras: [{ calculo: 'parrilla', datos: { frente_m: 1.2, mesada: true } }] }, []);
    expect(con.elementos.map((x: any) => x.nombre)).toEqual(expect.arrayContaining(['Hierro aletado 8 mm', 'Piedra partida 6-20']));
    const confirmados = (e: any) => e.elementos.filter((x: any) => x.estado === 'confirmado').map((x: any) => x.nombre);
    const sin = C.armar(C.unir({ elementos: con.elementos, obras: [{ calculo: 'parrilla', datos: { mesada: false } }] }, con).respuesta, []);
    expect(confirmados(sin)).toEqual(MAMPOSTERIA);
    const otraVez = C.armar(C.unir({ elementos: sin.elementos, obras: [{ calculo: 'parrilla', datos: { mesada: true } }] }, sin).respuesta, []);
    expect(confirmados(otraVez).sort()).toEqual(confirmados(con).sort());
  });

  it('muro con encadenado: dos obras, sin mezclar sus materiales', () => {
    const e = O.conversacionV2.armar({ elementos: [], obras: [{ calculo: 'muro', datos: { largo_m: 5, alto_m: 2, ladrillo: 'hueco_12' } }, { calculo: 'encadenado', datos: { metros: 12 } }] }, []);
    const materiales = e.elementos.map((x: any) => x.cantidad.material);
    expect(new Set(materiales).size).toBe(9);
    expect(new Set(e.elementos.map((x: any) => x.nombre)).size).toBe(9);
    expect(O.cantidadesV2.calcularTodo(O.conversacionV2.salida(e)).items.every((x: any) => x.estado === 'calculada')).toBe(true);
  });

  it('un kit que no dice qué trae queda como está: no se inventa', () => {
    const e = O.conversacionV2.armar({ elementos: [kit] }, [['ia', '¿Sumo un kit de herramientas?']]);
    expect(e.elementos.map((x: any) => x.nombre)).toEqual([kit.nombre]);
  });

  it('cerrar con una propuesta sin resolver no deja el chat trabado: le pregunta al cliente', async () => {
    const { f } = await charla([{ ...inicio, trabajo: 'pintar' }, r([fija('Látex'), fija('Lija', 'propuesto')], { trabajo: 'pintar' })], 'quiero pintar');
    expect(f.sesion.fase).toBe('charla');
    expect(f.sesion.turnos.at(-1)).toEqual(['ia', 'Antes de cerrar la lista: ¿Sumo a la lista lija, o ya lo tenés?']);
  });
});

describe('stock en la importación', () => {
  it('entiende sí, no, números y vacío', () => {
    expect(leerStock('Sí')).toBe(true);
    expect(leerStock('sin stock')).toBe(false);
    expect(leerStock('12')).toBe(true);
    expect(leerStock('0')).toBe(false);
    expect(leerStock('')).toBeNull();
    expect(leerStock('consultar')).toBeUndefined();
  });

  it('una columna de stock que no se entiende avisa y queda sin confirmar', () => {
    const filas = validarFilas(
      [{ Código: 'A1', Descripción: 'Cemento x 50 kg', Precio: '12000', Stock: 'consultar' }],
      proponerMapeo(['Código', 'Descripción', 'Precio', 'Stock'], null),
      [],
    );
    expect(filas[0].valores!.stock).toBeNull();
    expect(filas[0].advertencias.some((a) => /stock/i.test(a.mensaje))).toBe(true);
  });
});

describe('la lista de El Tornillo llega a la Consola', () => {
  beforeEach(() => reiniciarParaPruebas());

  it('importa, se revisa la cola y las ofertas aparecen en el catálogo de la Consola', async () => {
    const buffer = readFileSync('public/ejemplos/lista-ejemplo-el-tornillo.xlsx');
    const archivo = new File([buffer], 'lista-ejemplo-el-tornillo.xlsx');
    const leido = await leerArchivo(archivo);
    const local = obtenerDatos().locales.find((l) => l.nombre === 'Ferretería El Tornillo')!;
    const mapeo = proponerMapeo(leido.encabezados, null);
    const filas = validarFilas(leido.filas, mapeo, (await api.ofertasDelLocal(local.id)).map((o) => o.oferta));
    await api.confirmarImportacion(local.id, archivo.name, mapeo, filas);
    // Lo que no vino en la lista deja de llegarle a la Consola
    const antes = (await api.obtenerCatalogoConsola()).resumen.find((r) => r.localId === local.id)!.incluidas;
    expect((await api.obtenerCatalogoConsola()).excluidas.some((e) => e.localId === local.id && e.motivo === 'fuera_de_lista')).toBe(true);

    // Las nuevas esperan revisión: todavía no le llegan a la Consola
    const pendientes = (await api.obtenerSugerencias('pendiente')).filter((s) => s.oferta.localId === local.id && s.oferta.importacionId);
    expect(pendientes.length).toBeGreaterThan(0);

    // Se aceptan las que tienen tipo propuesto
    const conTipo = pendientes.filter((s) => s.sugerencia.propuesta.tipoId);
    expect(conTipo.length).toBeGreaterThan(0);
    const { aceptadas } = await api.aceptarEnLote(conTipo.map((s) => s.sugerencia.id));
    expect(aceptadas).toBeGreaterThan(0);
    const despues = await api.obtenerCatalogoConsola();
    expect(despues.resumen.find((r) => r.localId === local.id)!.incluidas).toBeGreaterThan(antes);
  });
});

describe('locales que no están activos', () => {
  it('no se recomiendan: sus ofertas quedan afuera con el motivo', () => {
    for (const estado of ['suspendido', 'pendiente']) {
      const d = crearDatosSemilla();
      const local = d.locales[2];
      expect(catalogoParaConsola(d).locales.some((l) => l.id === `local-${local.id}`)).toBe(true);
      local.estado = estado;
      const c = catalogoParaConsola(d);
      expect(c.locales.some((l) => l.id === `local-${local.id}`)).toBe(false);
      expect(c.locales).toHaveLength(d.locales.length - 1);
      const r = c.resumen.find((x) => x.localId === local.id)!;
      expect(r).toMatchObject({ incluidas: 0, excluidas: r.ofertas });
      expect(c.excluidas.filter((e) => e.localId === local.id).every((e) => e.motivo === 'local_inactivo')).toBe(true);
      expect(c.conAviso.some((x) => x.localId === local.id)).toBe(false);
    }
  });
});

describe('datos faltantes o mal cargados: llegan igual, con aviso', () => {
  const incluida = (c: ReturnType<typeof catalogoParaConsola>, ofertaId: number) =>
    c.locales.flatMap((l) => l.ofertas).find((o) => o.id === `oferta-${ofertaId}`);

  it('los productos con atributos obligatorios faltantes entran y quedan marcados como incompletos', () => {
    const d = crearDatosSemilla();
    const c = catalogoParaConsola(d);
    const incompletas = c.conAviso.filter((x) => x.avisos.some((a) => a.tipo === 'incompleto'));
    expect(incompletas.length).toBeGreaterThan(20);
    for (const x of incompletas) {
      const o = incluida(c, x.ofertaId)!;
      expect(o).toBeTruthy();
      expect(o.avisos!.some((a) => a.startsWith('Falta '))).toBe(true);
    }
    expect(c.resumen.reduce((a, r) => a + r.conAviso, 0)).toBe(c.conAviso.length);
  });

  it('un precio diez veces más caro se marca, pero la oferta le llega igual a la Consola', () => {
    const d = crearDatosSemilla();
    const antes = catalogoParaConsola(d);
    const latex = antes.locales.flatMap((l) => l.ofertas).filter((o) => o.tipoId === 'latex_interior');
    expect(latex.length).toBeGreaterThanOrEqual(4);
    const id = Number(latex[0].id.replace('oferta-', ''));
    d.ofertas.find((o) => o.id === id)!.precio *= 10;
    const c = catalogoParaConsola(d);
    const o = incluida(c, id)!;
    expect(o).toBeTruthy();
    expect(o.avisos!.some((a) => /veces lo habitual/.test(a))).toBe(true);
    expect(c.conAviso.find((x) => x.ofertaId === id)!.avisos.some((a) => a.tipo === 'precio_fuera_de_rango')).toBe(true);
  });

  it('un precio muy bajo también se marca', () => {
    const d = crearDatosSemilla();
    const id = Number(
      catalogoParaConsola(d)
        .locales.flatMap((l) => l.ofertas)
        .find((o) => o.tipoId === 'latex_interior')!
        .id.replace('oferta-', ''),
    );
    d.ofertas.find((o) => o.id === id)!.precio /= 10;
    expect(incluida(catalogoParaConsola(d), id)!.avisos!.some((a) => /mucho menos que lo habitual/.test(a))).toBe(true);
  });

  it('marca cuando el nombre que escribió el local contradice los atributos del producto', () => {
    const d = crearDatosSemilla();
    const o = d.ofertas.find((x) => x.productoId && /blanc/i.test(x.nombreOriginal) && catalogoParaConsola(d).locales.some((l) => l.ofertas.some((y) => y.id === `oferta-${x.id}`)))!;
    expect(o).toBeTruthy();
    const p = d.productos.find((x) => x.id === o.productoId)!;
    p.atributos = { ...p.atributos, color: 'negro' };
    const c = catalogoParaConsola(d);
    const aviso = c.conAviso.find((x) => x.ofertaId === o.id)!.avisos.find((a) => a.tipo === 'contradice_nombre');
    expect(aviso?.texto).toMatch(/blanco.*negro/);
    expect(incluida(c, o.id)).toBeTruthy();
  });
});

describe('revisar los avisos a mano', () => {
  it('"está bien así" saca el aviso, y vuelve si el dato cambia; lo incompleto no se puede dar por bueno', async () => {
    reiniciarParaPruebas();
    const antes = await api.obtenerCatalogoConsola();
    const id = Number(antes.locales.flatMap((l) => l.ofertas).find((o) => o.tipoId === 'latex_interior')!.id.replace('oferta-', ''));
    const original = obtenerDatos().ofertas.find((o) => o.id === id)!.precio;
    await api.actualizarOferta(id, { precio: original * 10 });
    const conAviso = (await api.obtenerCatalogoConsola()).conAviso.find((x) => x.ofertaId === id)!;
    const precio = conAviso.avisos.filter((a) => a.tipo === 'precio_fuera_de_rango');
    expect(precio).toHaveLength(1);
    await api.aceptarAvisos(id, precio.map((a) => a.texto));
    const despues = (await api.obtenerCatalogoConsola()).conAviso.find((x) => x.ofertaId === id);
    expect(despues?.avisos.some((a) => a.tipo === 'precio_fuera_de_rango') ?? false).toBe(false);
    await api.actualizarOferta(id, { precio: original * 12 });
    const otraVez = (await api.obtenerCatalogoConsola()).conAviso.find((x) => x.ofertaId === id)!;
    expect(otraVez.avisos.some((a) => a.tipo === 'precio_fuera_de_rango')).toBe(true);

    const incompleta = (await api.obtenerCatalogoConsola()).conAviso.find((x) => x.avisos.some((a) => a.tipo === 'incompleto'))!;
    await api.aceptarAvisos(incompleta.ofertaId, incompleta.avisos.map((a) => a.texto));
    expect((await api.obtenerCatalogoConsola()).conAviso.find((x) => x.ofertaId === incompleta.ofertaId)!.avisos.some((a) => a.tipo === 'incompleto')).toBe(true);
  });
});
