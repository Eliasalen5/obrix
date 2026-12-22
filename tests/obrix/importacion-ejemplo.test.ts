import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { leerArchivo, generarPlantilla } from '@/lib/obrix/cliente/excel';
import { camposSinMapear, proponerMapeo, validarFilas } from '@/lib/obrix/dominio/importacion';
import { reiniciarParaPruebas } from './almacen-memoria';
import * as api from '@/lib/obrix/servidor/api';

vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria'));

describe('importación con la lista de ejemplo', () => {
  beforeEach(() => reiniciarParaPruebas());

  it.each(['xlsx', 'csv'])('lee la lista (%s), propone columnas, valida y actualiza la cola de revisión', async (ext) => {
    const buffer = readFileSync(`public/ejemplos/lista-ejemplo-el-tornillo.${ext}`);
    const archivo = new File([buffer], `lista-ejemplo-el-tornillo.${ext}`);
    const leido = await leerArchivo(archivo);
    expect(leido.encabezados).toEqual(['Cod. Art.', 'Descripción', 'Marca', 'EAN', 'P. Venta c/IVA', 'Rubro']);
    const local = (await api.obtenerLocales()).find((l) => l.nombre === 'Ferretería El Tornillo')!;
    const mapeo = proponerMapeo(leido.encabezados, null);
    expect(mapeo).toMatchObject({ codigo_local: 'Cod. Art.', nombre: 'Descripción', marca: 'Marca', gtin: 'EAN', precio: 'P. Venta c/IVA', categoria: 'Rubro' });
    expect(camposSinMapear(mapeo)).toEqual([]);

    const ofertas = (await api.ofertasDelLocal(local.id)).map((o) => o.oferta);
    const filas = validarFilas(leido.filas, mapeo, ofertas);
    const errores = filas.filter((f) => f.estado === 'error');
    expect(errores.map((f) => f.errores[0].mensaje)).toHaveLength(4); // sin precio, sin código, precio "consultar", código repetido
    expect(filas.some((f) => f.advertencias.some((a) => /precio/i.test(a.mensaje)))).toBe(true);
    expect(filas.some((f) => f.advertencias.some((a) => /barras/i.test(a.mensaje)))).toBe(true);

    const pendientesAntes = (await api.obtenerSugerencias('pendiente')).length;
    const imp = await api.confirmarImportacion(local.id, archivo.name, mapeo, filas);
    expect(imp.ofertasNuevas).toBe(6);
    expect(imp.ofertasNoIncluidas).toBe(4);
    expect((await api.obtenerSugerencias('pendiente')).length).toBe(pendientesAntes + 6);
    // El mapeo queda guardado para la próxima
    expect((await api.obtenerLocales()).find((l) => l.id === local.id)!.mapeoExcel).toEqual(mapeo);
  });

  it('la plantilla Obrix se lee y se reconoce sola', async () => {
    const buffer = await generarPlantilla();
    const leido = await leerArchivo(new File([buffer], 'plantilla-obrix.xlsx'));
    expect(camposSinMapear(proponerMapeo(leido.encabezados, null))).toEqual([]);
    expect(leido.filas).toHaveLength(1);
  });
});
