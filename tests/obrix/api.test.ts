import { describe, it, expect, beforeEach, vi } from 'vitest';
import { validarFilas } from '@/lib/obrix/dominio/importacion';
import { atributosFaltantes } from '@/lib/obrix/dominio/catalogo';
import { obtenerDatos, reiniciarParaPruebas } from './almacen-memoria';
import * as api from '@/lib/obrix/servidor/api';

vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria'));

// Los flujos del panel se prueban con los 3 locales del prototipo; los de la Consola tienen sus pruebas aparte
beforeEach(() => reiniciarParaPruebas({ localesConsola: false }));

describe('carga manual', () => {
  it('un producto existente solo suma la oferta, ya revisada', async () => {
    const d = obtenerDatos();
    const producto = d.productos.find((p) => p.nombre === 'Cinta métrica 8 m')!;
    const local = d.locales.find((l) => !d.ofertas.some((o) => o.localId === l.id && o.productoId === producto.id))!;
    const o = await api.crearOferta(local.id, producto.id, {
      codigoLocal: 'X-1',
      nombreOriginal: 'Cinta 8 m',
      precio: 20000,
      presentacion: null,
      cantidad: 1,
      unidadCodigo: 'C62',
    });
    expect(o.estadoEmparejamiento).toBe('revisado');
    const ficha = await api.obtenerFicha(producto.id);
    expect(ficha!.ofertas.some((x) => x.oferta.id === o.id)).toBe(true);
  });

  it('un producto nuevo queda provisorio, se ve en la búsqueda y va a revisión', async () => {
    const tarugos = obtenerDatos().categorias.find((c) => c.nombre === 'Tarugos')!;
    const { producto } = await api.crearProductoYOferta(
      1,
      {
        nombre: 'Tarugo nylon 12 mm',
        marcaId: null,
        marcaNueva: 'Marca Nueva',
        categoriaId: tarugos.id,
        modelo: null,
        gtin: null,
        atributos: { diametro_mm: 12 },
        contenido: 25,
        unidadCodigo: 'C62',
      },
      { codigoLocal: 'FER-12', nombreOriginal: 'TARUGO 12 X 25', precio: 3000, presentacion: 'Bolsa', cantidad: 25, unidadCodigo: 'C62' },
    );
    expect(producto.estado).toBe('provisorio');
    const r = await api.buscar({ texto: 'tarugo 12' });
    expect(r.resultados[0].producto.id).toBe(producto.id);
    const pendientes = await api.obtenerSugerencias('pendiente');
    const s = pendientes.find((x) => x.sugerencia.propuesta.productoId === producto.id)!;
    await api.resolverSugerencia(s.sugerencia.id, { tipo: 'emparejar', productoId: producto.id });
    expect(obtenerDatos().productos.find((p) => p.id === producto.id)!.estado).toBe('aprobado');
  });

  it('deja entrar productos con atributos faltantes y frena los mal cargados', async () => {
    const tarugos = obtenerDatos().categorias.find((c) => c.nombre === 'Tarugos')!;
    const base = {
      nombre: 'X',
      marcaId: null,
      marcaNueva: null,
      categoriaId: tarugos.id,
      modelo: null,
      gtin: null,
      contenido: 1,
      unidadCodigo: 'C62',
    };
    const oferta = { nombreOriginal: 'X', precio: 1, presentacion: null, cantidad: 1, unidadCodigo: 'C62' };
    // Falta el diámetro: el producto entra igual y queda incompleto
    const { producto } = await api.crearProductoYOferta(1, { ...base, atributos: {} }, { ...oferta, codigoLocal: 'Z' });
    expect(atributosFaltantes(obtenerDatos(), producto.categoriaId, producto.atributos)).toEqual(['diámetro']);
    // Un valor que no es número sí se frena
    await expect(
      api.crearProductoYOferta(1, { ...base, atributos: { diametro_mm: 'ocho' } }, { ...oferta, codigoLocal: 'Z2' }),
    ).rejects.toThrow('tiene que ser un número');
    const existente = obtenerDatos().ofertas.find((o) => o.localId === 1)!;
    const otro = obtenerDatos().productos.find((p) => !obtenerDatos().ofertas.some((o) => o.localId === 1 && o.productoId === p.id))!;
    await expect(
      api.crearOferta(1, otro.id, {
        codigoLocal: existente.codigoLocal,
        nombreOriginal: 'x',
        precio: 1,
        presentacion: null,
        cantidad: 1,
        unidadCodigo: 'C62',
      }),
    ).rejects.toThrow('ya lo usa');
  });
});

describe('importación y revisión', () => {
  it('importa, actualiza por código, marca las que no vinieron y propone emparejamientos', async () => {
    const local = 2;
    const actuales = obtenerDatos().ofertas.filter((o) => o.localId === local);
    const primera = actuales[0];
    const filas = [
      { Código: primera.codigoLocal, Descripción: primera.nombreOriginal, Precio: String(primera.precio + 100) },
      { Código: 'NUEVO-1', Descripción: 'Latex interior blanco mate Alba x 20 lts', Precio: '125.000' },
      { Código: 'NUEVO-2', Descripción: 'Sin precio', Precio: '' },
    ];
    const mapeo = { codigo_local: 'Código', nombre: 'Descripción', precio: 'Precio' };
    const validadas = validarFilas(filas, mapeo, actuales);
    const imp = await api.confirmarImportacion(local, 'lista.xlsx', mapeo, validadas);
    expect(imp).toMatchObject({
      filasTotales: 3,
      filasError: 1,
      ofertasNuevas: 1,
      ofertasActualizadas: 1,
      ofertasNoIncluidas: actuales.length - 1,
    });
    const d = obtenerDatos();
    expect(d.ofertas.find((o) => o.id === primera.id)).toMatchObject({
      precio: primera.precio + 100,
      precioAnterior: primera.precio,
      productoId: primera.productoId,
    });
    const nueva = d.ofertas.find((o) => o.codigoLocal === 'NUEVO-1')!;
    const s = d.sugerencias.find((x) => x.ofertaId === nueva.id)!;
    expect(s.tipo).toBe('emparejamiento');
    expect(d.productos.find((p) => p.id === s.propuesta.productoId)!.nombre).toBe('Látex interior mate blanco 20 L');

    // Aceptar en lote empareja y aprende el texto del local
    const r = await api.aceptarEnLote([s.id]);
    expect(r.aceptadas).toBe(1);
    const producto = obtenerDatos().productos.find((p) => p.id === s.propuesta.productoId)!;
    expect(producto.textosAlternativos).toContain('Latex interior blanco mate Alba x 20 lts');
    expect((await api.metricaRevision()).porcentaje).toBe(100);
    expect((await api.obtenerFilasImportacion(imp.id)).length).toBe(3);
  });

  it('acepta un producto nuevo con datos corregidos', async () => {
    const pendientes = await api.obtenerSugerencias('pendiente');
    const taco = pendientes.find((x) => x.oferta.nombreOriginal === 'Taco nylon 10 mm x 50')!;
    await api.resolverSugerencia(taco.sugerencia.id, {
      tipo: 'nuevo',
      producto: {
        nombre: 'Tarugo nylon 10 mm',
        marcaId: null,
        marcaNueva: null,
        categoriaId: taco.sugerencia.propuesta.categoriaId!,
        modelo: null,
        gtin: null,
        atributos: { diametro_mm: 10, material: 'nylon' },
        contenido: 50,
        unidadCodigo: 'C62',
      },
    });
    const r = await api.buscar({ texto: 'taco 10' });
    expect(r.resultados[0].producto.nombre).toBe('Tarugo nylon 10 mm');
    expect(obtenerDatos().sugerencias.find((s) => s.id === taco.sugerencia.id)!.estado).toBe('editada');
  });

  it('si un provisorio era un duplicado, sus ofertas pasan al existente', async () => {
    const pendientes = await api.obtenerSugerencias('pendiente');
    const sellador = pendientes.find((x) => x.oferta.nombreOriginal.startsWith('SELLADOR'))!;
    const destino = obtenerDatos().productos.find((p) => p.nombre.startsWith('Cinta de enmascarar'))!;
    const provisorioId = sellador.sugerencia.propuesta.productoId!;
    await api.resolverSugerencia(sellador.sugerencia.id, { tipo: 'emparejar', productoId: destino.id });
    expect(obtenerDatos().productos.some((p) => p.id === provisorioId)).toBe(false);
    expect(obtenerDatos().ofertas.find((o) => o.id === sellador.oferta.id)!.productoId).toBe(destino.id);
  });
});

describe('un local suspendido no se le muestra al cliente', () => {
  it('sale del buscador, la ficha, el comparador y las alternativas, pero el producto se puede seguir cargando', async () => {
    const d = obtenerDatos();
    const producto = d.productos.find((p) => p.nombre === 'Tarugo nylon 8 mm con tope')!;
    const [uno, ...otros] = d.locales;
    const encontrar = async () => (await api.buscar({ texto: 'taco 8' })).resultados.find((r) => r.producto.id === producto.id);
    expect((await encontrar())!.cantidadLocales).toBe(3);

    uno.estado = 'suspendido';
    expect((await encontrar())!.cantidadLocales).toBe(2);
    expect((await api.buscar({ localIds: [uno.id] })).resultados).toEqual([]);
    expect((await api.buscar({})).facetas.locales.some((f) => f.valor === String(uno.id))).toBe(false);
    const [ficha] = await api.obtenerFichas([producto.id]);
    expect(ficha.ofertas.map((o) => o.local.id)).not.toContain(uno.id);
    expect((await api.obtenerAlternativas(producto.id)).flatMap((r) => r.ofertas).some((o) => o.localId === uno.id)).toBe(false);

    // Si nadie activo lo vende: no está en el buscador, la ficha abre sin precios y un comercio lo encuentra igual para cargarlo
    for (const l of otros) l.estado = 'pendiente';
    expect(await encontrar()).toBeUndefined();
    expect((await api.obtenerFicha(producto.id))!.ofertas).toEqual([]);
    expect((await api.buscarParecidos(uno.id, 'taco 8')).some((p) => p.producto.id === producto.id)).toBe(true);
  });
});
