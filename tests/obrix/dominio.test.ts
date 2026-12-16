import { describe, it, expect } from "vitest";
import { crearDatosSemilla } from '@/lib/obrix/semilla';
import { alternativas, buscar } from '@/lib/obrix/dominio/busqueda';
import { expandirSinonimos, validarAtributos } from '@/lib/obrix/dominio/catalogo';
import { proponerParaOferta } from '@/lib/obrix/dominio/emparejamiento';
import { extraerCantidad } from '@/lib/obrix/dominio/extraerCantidad';
import { completarGtin, gtinValido } from '@/lib/obrix/dominio/gtin';
import { leerNumero, proponerMapeo, validarFilas } from '@/lib/obrix/dominio/importacion';
import { normalizarTexto } from '@/lib/obrix/dominio/normalizar';
import { codigoDesdeTexto, precioPorUnidadBase } from '@/lib/obrix/dominio/unidades';

describe('normalización', () => {
  it('unifica unidades y saca tildes', () => {
    expect(normalizarTexto('Látex 20Lts.')).toBe('latex 20 l');
    expect(normalizarTexto('20 litros')).toBe('20 l');
    expect(normalizarTexto('Tarugo 8mm x100')).toBe('tarugo 8 mm x 100');
    expect(normalizarTexto('media pulgada')).toBe('1/2 pulgada');
    expect(normalizarTexto('Caño 1/2"')).toBe('cano 1/2 pulgada');
    expect(normalizarTexto('Cerámico 2,03 m²')).toBe('ceramico 2.03 m2');
  });

  it('reemplaza sinónimos, el más largo primero', () => {
    const datos = crearDatosSemilla();
    expect(expandirSinonimos('taco fisher 8', datos.sinonimos)).toBe('tarugo 8');
    expect(expandirSinonimos('placa durlock', datos.sinonimos)).toBe('placa de yeso');
  });
});

describe('unidades', () => {
  it('calcula precio por unidad base', () => {
    expect(precioPorUnidadBase(4800, 100, 'C62')).toBe(48);
    expect(precioPorUnidadBase(13900, 50, 'KGM')).toBe(278);
    expect(precioPorUnidadBase(6200, 450, 'GRM')).toBeCloseTo(13777.78, 2);
    expect(precioPorUnidadBase(21300, 2.03, 'MTK')).toBeCloseTo(10492.61, 2);
  });
  it('reconoce lo que escriben los locales', () => {
    expect(codigoDesdeTexto('Kg')).toBe('KGM');
    expect(codigoDesdeTexto('lts')).toBe('LTR');
    expect(codigoDesdeTexto('m²')).toBe('MTK');
    expect(codigoDesdeTexto('docena')).toBeNull();
  });
});

describe('lectura de cantidad desde el nombre', () => {
  it.each([
    ['Latex int alba blanco 20 lts', 20, 'LTR'],
    ['Tarugo nylon 8 mm x100', 100, 'C62'],
    ['Cemento Loma Negra 50kg', 50, 'KGM'],
    ['Cable 2,5 mm rollo 100 m', 100, 'MTR'],
    ['Cable 2.5 x metro', 1, 'MTR'],
    ['Ceramico 45x45 caja 2,03 m2', 2.03, 'MTK'],
  ])('%s', (nombre, cantidad, unidad) => {
    expect(extraerCantidad(nombre)).toMatchObject({ cantidad, unidadCodigo: unidad });
  });
  it('no confunde medidas con contenido', () => {
    expect(extraerCantidad('Llave de paso 1/2 pulgada')).toBeNull();
    expect(extraerCantidad('Mecha widia 8 mm')).toBeNull();
  });
});

describe('GTIN', () => {
  it('valida el dígito verificador', () => {
    expect(gtinValido('7790070012050')).toBe(gtinValido(completarGtin('779007001205')));
    expect(gtinValido(completarGtin('779123456789'))).toBe(true);
    expect(gtinValido('7791234567891')).toBe(
      gtinValido(completarGtin('779123456789')) && completarGtin('779123456789') === '7791234567891',
    );
    expect(gtinValido('123')).toBe(false);
  });
});

describe('datos de prueba', () => {
  const datos = crearDatosSemilla();
  it('tienen 3 locales con 50 productos cada uno como mínimo, más los 8 de la Consola', () => {
    expect(datos.locales.length).toBe(11);
    for (const l of datos.locales.slice(0, 3)) {
      expect(datos.ofertas.filter((o) => o.localId === l.id && o.productoId != null).length).toBeGreaterThanOrEqual(50);
    }
  });
  it('los atributos de cada producto cumplen con su categoría', () => {
    for (const p of datos.productos) expect([p.nombre, validarAtributos(datos, p.categoriaId, p.atributos)]).toEqual([p.nombre, []]);
  });
  it('dejan propuestas pendientes en la cola', () => {
    expect(datos.sugerencias.filter((s) => s.estado === 'pendiente').length).toBeGreaterThanOrEqual(6);
  });
});

describe('búsqueda', () => {
  const datos = crearDatosSemilla({ localesConsola: false });
  it('"taco 8" encuentra el tarugo de 8 mm con el precio de los 3 locales', () => {
    const r = buscar(datos, { texto: 'taco 8' });
    const fischer = r.resultados.find((x) => x.producto.nombre === 'Tarugo nylon 8 mm con tope');
    expect(fischer).toBeDefined();
    expect(fischer!.cantidadLocales).toBe(3);
    expect(r.resultados.every((x) => !x.producto.nombre.includes('6 mm'))).toBe(true);
  });
  it('tolera errores de tipeo y tildes', () => {
    const r = buscar(datos, { texto: 'latex interor blanco' });
    expect(r.resultados.some((x) => x.producto.nombre.startsWith('Látex interior'))).toBe(true);
  });
  it('filtra por atributos de la categoría', () => {
    const tarugos = datos.categorias.find((c) => c.nombre === 'Tarugos')!;
    const r = buscar(datos, { categoriaId: tarugos.id, atributos: { diametro_mm: ['6'] } });
    expect(r.resultados.length).toBe(1);
    expect(r.facetas.atributos.find((f) => f.atributo.clave === 'diametro_mm')!.valores.length).toBeGreaterThan(1);
  });
  it('"Ver alternativas" compara látex de distintas marcas y tamaños por litro', () => {
    const alba20 = datos.productos.find((p) => p.nombre === 'Látex interior mate blanco 20 L' && p.marcaId === 16)!;
    const alt = alternativas(datos, alba20.id);
    expect(alt.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < alt.length; i++) expect(alt[i].precioUnidadBaseMin).toBeGreaterThanOrEqual(alt[i - 1].precioUnidadBaseMin);
  });
});

describe('emparejamiento', () => {
  const datos = crearDatosSemilla({ localesConsola: false });
  const sugerenciaDe = (nombre: string) => {
    const o = datos.ofertas.find((x) => x.nombreOriginal === nombre)!;
    return datos.sugerencias.find((s) => s.ofertaId === o.id)!;
  };
  it('empareja por GTIN con confianza alta', () => {
    const s = sugerenciaDe('Membrana liquida techos x 20 kg');
    expect(s.origen).toBe('gtin');
    expect(s.confianza).toBeGreaterThan(0.9);
  });
  it('empareja por texto el látex escrito de otra forma', () => {
    const s = sugerenciaDe('LATEX INT. MATE BLANCO ALBA 20L');
    expect(s.tipo).toBe('emparejamiento');
    const p = datos.productos.find((x) => x.id === s.propuesta.productoId)!;
    expect(p.nombre).toBe('Látex interior mate blanco 20 L');
    expect(p.marcaId).toBe(16);
  });
  it('propone producto nuevo con categoría para el taco de 10 mm', () => {
    const s = sugerenciaDe('Taco nylon 10 mm x 50');
    expect(s.tipo).toBe('producto_nuevo');
    expect(datos.categorias.find((c) => c.id === s.propuesta.categoriaId)?.nombre).toBe('Tarugos');
    expect(s.propuesta.atributos.diametro_mm).toBe(10);
  });
  it('no empareja un ladrillo de otra medida', () => {
    const s = sugerenciaDe('Ladrillo hueco 8x18x33');
    expect(s.tipo).toBe('producto_nuevo');
    expect(datos.categorias.find((c) => c.id === s.propuesta.categoriaId)?.nombre).toBe('Ladrillos huecos');
  });
  it('vuelve a proponer igual para la misma oferta', () => {
    const o = datos.ofertas.find((x) => x.nombreOriginal === 'Taco nylon 10 mm x 50')!;
    expect(proponerParaOferta(datos, o).tipo).toBe('producto_nuevo');
  });
});

describe('importación', () => {
  it('lee precios en formato argentino', () => {
    expect(leerNumero('$ 4.500,50')).toBe(4500.5);
    expect(leerNumero('4.500')).toBe(4500);
    expect(leerNumero('12.5')).toBe(12.5);
    expect(leerNumero('1.250.000')).toBe(1250000);
    expect(leerNumero('abc')).toBeNull();
  });

  it('propone el mapeo de columnas de un Excel propio', () => {
    const m = proponerMapeo(['Código', 'Descripción', 'Precio final', 'Marca', 'EAN', 'Rubro'], null);
    expect(m).toEqual({
      codigo_local: 'Código',
      nombre: 'Descripción',
      precio: 'Precio final',
      marca: 'Marca',
      gtin: 'EAN',
      categoria: 'Rubro',
    });
  });

  it('valida fila por fila con errores y advertencias', () => {
    const datos = crearDatosSemilla();
    const mapeo = { codigo_local: 'cod', nombre: 'nom', precio: 'pre', gtin: 'ean' };
    const existente = datos.ofertas.find((o) => o.localId === 3)!;
    const filas = [
      { cod: 'A1', nom: 'Cemento 50kg', pre: '13.900', ean: '' },
      { cod: 'A2', nom: 'Algo sin medida', pre: '', ean: '' },
      { cod: 'A1', nom: 'Repetido x 10', pre: '100', ean: '' },
      { cod: 'A3', nom: 'Taco x 100', pre: '4800', ean: '7791234567890' },
      { cod: existente.codigoLocal, nom: existente.nombreOriginal, pre: String(existente.precio * 3), ean: '' },
    ];
    const r = validarFilas(
      filas,
      mapeo,
      datos.ofertas.filter((o) => o.localId === 3),
    );
    expect(r[0]).toMatchObject({ estado: 'advertencia', valores: { precio: 13900, cantidad: 50, unidadCodigo: 'KGM' } });
    expect(r[1].estado).toBe('error');
    expect(r[2].errores[0].mensaje).toContain('ya aparece en la fila 2');
    expect(r[4].accion).toBe('actualiza');
    expect(r[4].advertencias.some((a) => a.mensaje.includes('subió'))).toBe(true);
  });
});
