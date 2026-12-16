import { describe, it, expect, beforeEach, vi } from 'vitest';
import { obtenerDatos, reiniciarParaPruebas } from './almacen-memoria';
import * as api from '@/lib/obrix/servidor/api';
import { cargarPruebas, claveEscenario, ESCENARIOS, informePruebas, leerLineasPropias, localDePruebas, quitarLocalDePruebas } from '@/lib/obrix/servidor/pruebas';

vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria'));

const todos = ESCENARIOS.map(claveEscenario);

describe('entorno de pruebas', () => {
  beforeEach(() => reiniciarParaPruebas());

  it('carga todos los casos y explica qué pasó con cada línea', async () => {
    const r = await cargarPruebas(todos, leerLineasPropias('Caño PVC 110 mm x 4 m; 18000; Tigre\n; 500'));
    expect(r.rechazadasAMano).toEqual([]);
    const informe = await informePruebas();
    expect(informe).toHaveLength(ESCENARIOS.length + 2);
    // Cada caso de la lista tiene su línea en el informe
    for (const e of ESCENARIOS) expect(informe.some((l) => l.escenario === e)).toBe(true);

    const de = (codigo: string, nombre?: string) => informe.find((l) => l.codigo === codigo && (!nombre || l.cargado.startsWith(nombre)))!;
    expect(de('PRB-014').etapa).toBe('rechazada_en_la_carga');
    expect(de('PRB-014').errores[0].mensaje).toBe('Falta el precio.');
    expect(de('PRB-020').errores[0].mensaje).toContain('mil quinientos');
    expect(de('PRB-002', 'Cemento Avellaneda').errores[0].mensaje).toContain('ya aparece en la fila');
    expect(de('PRB-025').advertencias[0].mensaje).toContain('no es válido');
    // Lo que no se puede clasificar queda en revisión con la razón
    expect(de('PRB-042').etapa).toBe('en_revision');
    expect(de('PRB-042').razones.some((x) => x.clase === 'bloquea')).toBe(true);
    // Lo cargado a mano sin un dato obligatorio
    expect(de('PRB-060').razones.some((x) => x.clase === 'falta' && /diámetro/.test(x.texto))).toBe(true);
    // Las líneas propias también
    expect(de('PROPIA-002').errores[0].mensaje).toBe('Falta el nombre.');
    // Todo lo que no fue rechazado en la carga está en revisión
    expect(informe.filter((l) => l.etapa !== 'rechazada_en_la_carga').every((l) => l.etapa === 'en_revision')).toBe(true);
  });

  it('al revisar, el informe muestra a dónde llegó cada línea', async () => {
    await cargarPruebas(todos, []);
    const pendientes = (await api.obtenerSugerencias('pendiente')).filter((s) => s.local === 'Local de pruebas');
    await api.aceptarEnLote(pendientes.map((s) => s.sugerencia.id));
    const informe = await informePruebas();
    const etapas = new Set(informe.map((l) => l.etapa));
    expect(etapas.has('en_consola') || etapas.has('en_consola_con_aviso')).toBe(true);
    expect(etapas.has('afuera')).toBe(true);
    // El precio cien veces más caro llega con aviso
    const caro = informe.find((l) => l.codigo === 'PRB-026')!;
    expect(caro.etapa).toBe('en_consola_con_aviso');
    expect(caro.avisos.some((a) => /veces lo habitual/.test(a))).toBe(true);
    // Lo que se aceptó sin tipo queda afuera, con el motivo
    expect(informe.filter((l) => l.etapa === 'afuera').every((l) => (l.afuera ?? '').length > 0)).toBe(true);
  });

  it('volver a cargar empieza de cero y quitar el local no toca a los demás', async () => {
    const antes = obtenerDatos();
    const otras = antes.ofertas.length;
    const productos = antes.productos.length;
    await cargarPruebas(todos, []);
    await cargarPruebas(todos, []);
    expect((await informePruebas()).length).toBe(ESCENARIOS.length);
    await quitarLocalDePruebas();
    const despues = obtenerDatos();
    expect(localDePruebas(despues)).toBeUndefined();
    expect(despues.ofertas.length).toBe(otras);
    expect(despues.productos.length).toBe(productos);
  });
});
