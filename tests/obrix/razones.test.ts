import { describe, it, expect, beforeEach, vi } from 'vitest';
import { obtenerDatos, reiniciarParaPruebas } from './almacen-memoria';
import * as api from '@/lib/obrix/servidor/api';
import { atributosDeCategoria } from '@/lib/obrix/dominio/catalogo';
import { razonesDeRevision, seBloquea } from '@/lib/obrix/dominio/razones';
import type { Sugerencia } from '@/lib/obrix/dominio/tipos';

vi.mock('@/lib/obrix/servidor/contexto', () => import('./almacen-memoria'));

describe('por qué cada línea está en revisión', () => {
  beforeEach(() => reiniciarParaPruebas());

  it('cada pendiente dice por qué se propuso', async () => {
    const lista = await api.obtenerSugerencias('pendiente');
    expect(lista.length).toBeGreaterThan(0);
    for (const s of lista) {
      expect(s.razones.filter((r) => r.clase === 'por_que')).toHaveLength(1);
      expect(s.razones.every((r) => r.texto.length > 10)).toBe(true);
    }
    const gtin = lista.find((s) => s.sugerencia.origen === 'gtin')!;
    expect(gtin.razones[0].texto).toContain(gtin.oferta.gtin!);
  });

  it('marca como "no se puede aceptar así" justo las que aceptar en lote saltea', async () => {
    const lista = await api.obtenerSugerencias('pendiente');
    const bloqueadas = lista.filter((s) => seBloquea(s.razones)).map((s) => s.sugerencia.id);
    const r = await api.aceptarEnLote(lista.map((s) => s.sugerencia.id));
    expect(r.salteadas.map((x) => x.id).sort()).toEqual(bloqueadas.sort());
    expect(bloqueadas.length).toBeGreaterThan(0);
  });

  it('explica con valores lo que falta o está mal en un producto nuevo', () => {
    const d = obtenerDatos();
    const base = d.sugerencias.find((s) => s.estado === 'pendiente' && s.tipo === 'producto_nuevo' && s.propuesta.categoriaId)!;
    const oferta = d.ofertas.find((o) => o.id === base.ofertaId)!;
    const variar = (cambios: Partial<Sugerencia['propuesta']>): Sugerencia => ({
      ...base,
      propuesta: { ...base.propuesta, productoId: null, ...cambios },
    });

    // Sin categoría: no se puede aceptar
    const sinCategoria = razonesDeRevision(d, variar({ categoriaId: null }), oferta);
    expect(sinCategoria.some((r) => r.clase === 'bloquea' && /categoría probable/.test(r.texto))).toBe(true);

    // Sin tipo: se puede aceptar, pero no llega a la Consola
    const sinTipo = razonesDeRevision(d, variar({ tipoId: null }), oferta);
    expect(sinTipo.some((r) => r.clase === 'falta' && /no le llega a la Consola/.test(r.texto))).toBe(true);
    expect(seBloquea(sinTipo)).toBe(false);

    // Un atributo obligatorio vacío y uno numérico con texto
    const cat = d.categorias.find((c) => c.nivel === 3 && atributosDeCategoria(d, c.id).some((a) => a.obligatorio && a.tipo === 'numero'))!;
    const num = atributosDeCategoria(d, cat.id).find((a) => a.obligatorio && a.tipo === 'numero')!;
    const vacio = razonesDeRevision(d, variar({ categoriaId: cat.id, tipoId: null, atributos: {} }), oferta);
    expect(vacio.find((r) => r.clase === 'falta' && r.texto.startsWith('Falta '))?.texto).toContain(num.nombre.toLowerCase());
    const mal = razonesDeRevision(d, variar({ categoriaId: cat.id, tipoId: null, atributos: { [num.clave]: 'ocho' } }), oferta);
    expect(mal.find((r) => r.clase === 'bloquea')?.texto).toContain('tiene que ser un número');
  });

  it('avisa cuando el tamaño o la marca del local no coinciden con el producto propuesto', () => {
    const d = obtenerDatos();
    const s = d.sugerencias.find((x) => x.estado === 'pendiente' && x.tipo === 'emparejamiento')!;
    const oferta = { ...d.ofertas.find((o) => o.id === s.ofertaId)!, cantidad: 999 };
    const r = razonesDeRevision(d, s, oferta);
    expect(r.some((x) => x.clase === 'duda' && /El local dice 999/.test(x.texto))).toBe(true);
  });
});
