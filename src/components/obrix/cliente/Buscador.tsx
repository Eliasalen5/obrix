'use client';

import { useMemo, useState } from 'react';
import { Alert, Breadcrumb, Button, Card, Checkbox, Col, Empty, Input, InputNumber, List, Row, Select, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { obrixLecturaApi as api } from '@/lib/api/obrixLecturaClient';
import { useConsulta } from '../useConsulta';
import { BotonComparar, EtiquetaProducto } from '../comunes';
import { formatoContenido, formatoPesos, formatoPrecioUnidad } from '@/lib/obrix/dominio/unidades';
import type { FiltrosBusqueda, ResultadoProducto } from '@/lib/obrix/dominio/busqueda';
import type { Categoria, Id } from '@/lib/obrix/dominio/tipos';

type Orden = 'relevancia' | 'precio' | 'precio_unidad' | 'locales';

const lista = (v: string | null) => (v ? v.split(',').filter(Boolean) : []);

function leerFiltros(p: URLSearchParams): FiltrosBusqueda {
  return {
    texto: p.get('q') ?? '',
    categoriaId: p.get('cat') ? Number(p.get('cat')) : null,
    marcaIds: lista(p.get('marcas')).map(Number),
    localIds: lista(p.get('locales')).map(Number),
    precioMin: p.get('min') ? Number(p.get('min')) : null,
    precioMax: p.get('max') ? Number(p.get('max')) : null,
    atributos: p.get('atr') ? (JSON.parse(p.get('atr')!) as Record<string, string[]>) : {},
  };
}

function ResultadoItem({ r, locales }: { r: ResultadoProducto; locales: Array<{ id: Id; nombre: string }> }) {
  const [abierto, setAbierto] = useState(false);
  const nombreLocal = (id: Id) => locales.find((l) => l.id === id)?.nombre ?? '';
  return (
    <List.Item
      actions={[<BotonComparar key="c" productoId={r.producto.id} />]}
      extra={
        <div style={{ textAlign: 'right', minWidth: 170 }}>
          <div className="obx-sec">desde</div>
          <div style={{ fontSize: 20, fontWeight: 600 }}>{formatoPesos(r.precioMin)}</div>
          <div className="obx-sec">{formatoPrecioUnidad(r.precioUnidadBaseMin, r.producto.unidadCodigo)}</div>
          <div className="obx-sec">
            en {r.cantidadLocales} {r.cantidadLocales === 1 ? 'local' : 'locales'}
          </div>
        </div>
      }
    >
      <List.Item.Meta
        title={
          <Space wrap>
            <Link href={`/producto/${r.producto.id}`}>{r.producto.nombre}</Link>
            <EtiquetaProducto estado={r.producto.estado} />
          </Space>
        }
        description={`${r.marca ?? 'Sin marca'} · ${formatoContenido(r.producto.contenido, r.producto.unidadCodigo)} · ${r.categoria}`}
      />
      <Button type="link" size="small" style={{ paddingLeft: 0 }} onClick={() => setAbierto(!abierto)}>
        {abierto ? 'Ocultar precios por local' : 'Ver precios por local'}
      </Button>
      {abierto && (
        <table style={{ width: '100%', maxWidth: 520, fontSize: 13 }}>
          <tbody>
            {r.ofertas.map((o, i) => (
              <tr key={o.id} style={i === 0 ? { fontWeight: 600 } : undefined}>
                <td>{nombreLocal(o.localId)}</td>
                <td style={{ textAlign: 'right' }}>{formatoPesos(o.precio)}</td>
                <td style={{ textAlign: 'right' }} className="obx-sec">
                  {formatoPrecioUnidad(o.precioUnidadBase, o.unidadCodigo)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </List.Item>
  );
}

function rutaHasta(categorias: Categoria[], id: Id | null | undefined): Categoria[] {
  const ruta: Categoria[] = [];
  let c = categorias.find((x) => x.id === id);
  while (c) {
    ruta.unshift(c);
    const padre = c.padreId;
    c = categorias.find((x) => x.id === padre);
  }
  return ruta;
}

export default function Buscador() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const setParams = (p: URLSearchParams | Record<string, string>) => {
    const qs = new URLSearchParams(p).toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };
  const filtros = useMemo(() => leerFiltros(params), [params]);
  const [texto, setTexto] = useState(filtros.texto ?? '');
  const [orden, setOrden] = useState<Orden>('relevancia');
  const [min, setMin] = useState<number | null>(filtros.precioMin ?? null);
  const [max, setMax] = useState<number | null>(filtros.precioMax ?? null);
  const { datos: respuesta, cargando, error } = useConsulta(() => api.buscar(filtros), [params.toString()]);
  const { datos: referencias } = useConsulta(() => api.referencias(), []);
  const categorias = referencias?.categorias;

  const cambiar = (cambios: Record<string, string | null>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    setParams(p);
  };

  const alternarEnLista = (clave: 'marcas' | 'locales', valor: string, marcado: boolean) => {
    const actual = lista(params.get(clave));
    cambiar({ [clave]: (marcado ? [...actual, valor] : actual.filter((x) => x !== valor)).join(',') });
  };

  const alternarAtributo = (clave: string, valor: string, marcado: boolean) => {
    const atr = { ...(filtros.atributos ?? {}) };
    const actual = atr[clave] ?? [];
    atr[clave] = marcado ? [...actual, valor] : actual.filter((x) => x !== valor);
    if (!atr[clave].length) delete atr[clave];
    cambiar({ atr: Object.keys(atr).length ? JSON.stringify(atr) : null });
  };

  const resultados = useMemo(() => {
    const r = [...(respuesta?.resultados ?? [])];
    if (orden === 'precio') r.sort((a, b) => a.precioMin - b.precioMin);
    if (orden === 'precio_unidad') r.sort((a, b) => a.unidadBase.localeCompare(b.unidadBase) || a.precioUnidadBaseMin - b.precioUnidadBaseMin);
    if (orden === 'locales') r.sort((a, b) => b.cantidadLocales - a.cantidadLocales || a.precioMin - b.precioMin);
    return r;
  }, [respuesta, orden]);

  const ruta = rutaHasta(categorias ?? [], filtros.categoriaId);
  const hayFiltros = !!(filtros.categoriaId || filtros.marcaIds?.length || filtros.localIds?.length || filtros.precioMin || filtros.precioMax || Object.keys(filtros.atributos ?? {}).length);

  return (
    <>
      <div className="obx-panel" style={{ marginBottom: 16 }}>
        <Input.Search
          size="large"
          enterButton="Buscar"
          placeholder="¿Qué estás buscando? Ej.: látex blanco 20 litros, taco 8, durlock, cemento"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onSearch={(v) => cambiar({ q: v.trim() || null })}
          allowClear
        />
      </div>
      <Row gutter={16}>
        <Col xs={24} md={7} lg={6}>
          <Card size="small" className="obx-filtros" title="Filtrar" extra={hayFiltros && <Button size="small" type="link" onClick={() => setParams(filtros.texto ? { q: filtros.texto } : {})}>Limpiar</Button>}>
            <div className="obx-filtro-titulo">Categoría</div>
            {ruta.length > 0 && (
              <Breadcrumb
                style={{ marginBottom: 6 }}
                items={[
                  { title: <a onClick={() => cambiar({ cat: null, atr: null })}>Todas</a> },
                  ...ruta.map((c) => ({ title: <a onClick={() => cambiar({ cat: String(c.id), atr: null })}>{c.nombre}</a> })),
                ]}
              />
            )}
            {respuesta?.facetas.categorias.map((f) => (
              <div key={f.valor}>
                <a onClick={() => cambiar({ cat: f.valor, atr: null })}>{f.etiqueta}</a> <span className="obx-sec">({f.cantidad})</span>
              </div>
            ))}

            {respuesta && respuesta.facetas.atributos.length > 0 && (
              <>
                {respuesta.facetas.atributos.map((fa) => (
                  <div key={fa.atributo.clave}>
                    <div className="obx-filtro-titulo">{fa.atributo.nombre}</div>
                    {fa.valores.map((v) => (
                      <div key={v.valor}>
                        <Checkbox
                          checked={(filtros.atributos?.[fa.atributo.clave] ?? []).includes(v.valor)}
                          onChange={(e) => alternarAtributo(fa.atributo.clave, v.valor, e.target.checked)}
                        >
                          {v.etiqueta} <span className="obx-sec">({v.cantidad})</span>
                        </Checkbox>
                      </div>
                    ))}
                  </div>
                ))}
              </>
            )}

            {respuesta && respuesta.facetas.marcas.length > 0 && (
              <>
                <div className="obx-filtro-titulo">Marca</div>
                <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                  {respuesta.facetas.marcas.map((f) => (
                    <div key={f.valor}>
                      <Checkbox checked={filtros.marcaIds?.includes(Number(f.valor))} onChange={(e) => alternarEnLista('marcas', f.valor, e.target.checked)}>
                        {f.etiqueta} <span className="obx-sec">({f.cantidad})</span>
                      </Checkbox>
                    </div>
                  ))}
                </div>
              </>
            )}

            {respuesta && respuesta.facetas.locales.length > 0 && (
              <>
                <div className="obx-filtro-titulo">Local</div>
                {respuesta.facetas.locales.map((f) => (
                  <div key={f.valor}>
                    <Checkbox checked={filtros.localIds?.includes(Number(f.valor))} onChange={(e) => alternarEnLista('locales', f.valor, e.target.checked)}>
                      {f.etiqueta} <span className="obx-sec">({f.cantidad})</span>
                    </Checkbox>
                  </div>
                ))}
              </>
            )}

            <div className="obx-filtro-titulo">Precio</div>
            <Space.Compact style={{ width: '100%' }}>
              <InputNumber placeholder="Mínimo" value={min} onChange={setMin} min={0} style={{ width: '50%' }} />
              <InputNumber placeholder="Máximo" value={max} onChange={setMax} min={0} style={{ width: '50%' }} />
            </Space.Compact>
            <Button size="small" style={{ marginTop: 6 }} onClick={() => cambiar({ min: min ? String(min) : null, max: max ? String(max) : null })}>
              Aplicar precio
            </Button>
          </Card>
        </Col>
        <Col xs={24} md={17} lg={18}>
          <div className="obx-panel">
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }} wrap>
              <Typography.Text strong>
                {resultados.length} {resultados.length === 1 ? 'producto' : 'productos'}
                {filtros.texto ? ` para «${filtros.texto}»` : ''}
              </Typography.Text>
              <Space>
                <span className="obx-sec">Ordenar por</span>
                <Select<Orden>
                  value={orden}
                  onChange={setOrden}
                  style={{ width: 220 }}
                  options={[
                    { value: 'relevancia', label: 'Más relevantes' },
                    { value: 'precio', label: 'Menor precio' },
                    { value: 'precio_unidad', label: 'Menor precio por unidad' },
                    { value: 'locales', label: 'En más locales' },
                  ]}
                />
              </Space>
            </Space>
            {error && <Alert type="error" showIcon style={{ marginBottom: 8 }} message={error} />}
            {respuesta?.consultaExpandida && (
              <Alert type="info" showIcon style={{ marginBottom: 8 }} message={`Buscando también: ${respuesta.consultaExpandida}`} />
            )}
            {resultados.length === 0 && !cargando ? (
              <Empty description="No encontramos productos. Probá con otras palabras o sacá algún filtro." />
            ) : (
              <List
                itemLayout="vertical"
                dataSource={resultados}
                loading={cargando && !respuesta}
                pagination={{ pageSize: 15, showSizeChanger: false, hideOnSinglePage: true }}
                renderItem={(r) => <ResultadoItem key={r.producto.id} r={r} locales={referencias?.locales ?? []} />}
              />
            )}
            {resultados.some((r) => r.producto.estado === 'provisorio') && (
              <Tag color="orange" style={{ marginTop: 8 }}>
                Los productos «sin revisar» los cargó un local y todavía no se verificaron.
              </Tag>
            )}
          </div>
        </Col>
      </Row>
    </>
  );
}
