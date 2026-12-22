'use client';

import { Alert, Button, Empty, Table, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { obrixLecturaApi as api } from '@/lib/api/obrixLecturaClient';
import { useConsulta } from '../useConsulta';
import { useComparador, MAXIMO_COMPARADOR } from '../ComparadorProvider';
import { EtiquetaProducto } from '../comunes';
import { formatoValorAtributo } from '@/lib/obrix/dominio/catalogo';
import { formatoContenido, formatoPesos, formatoPrecioUnidad, unidadBaseDe } from '@/lib/obrix/dominio/unidades';
import type { Atributo } from '@/lib/obrix/dominio/tipos';

interface FilaComparacion {
  clave: string;
  etiqueta: string;
  valores: string[];
  /** Índice de la columna a resaltar como la mejor (precios) */
  mejor?: number;
}

export default function Comparador() {
  const router = useRouter();
  const navegar = (destino: string) => router.push(destino);
  const { ids, quitar, vaciar } = useComparador();
  const { datos: fichas, error } = useConsulta(() => (ids.length ? api.obtenerFichas(ids) : Promise.resolve({ ok: true as const, data: [] })), [ids.join(',')]);

  if (!ids.length)
    return (
      <div className="obx-panel">
        <Empty description={`Todavía no elegiste productos. Desde la búsqueda o la ficha, tocá «Comparar» en hasta ${MAXIMO_COMPARADOR} productos.`}>
          <Button type="primary" onClick={() => navegar('/ofertas')}>
            Ir a la búsqueda
          </Button>
        </Empty>
      </div>
    );
  if (error) return <Alert type="error" showIcon message={error} />;
  if (!fichas) return null;

  const mejorPrecio = fichas.map((f) => f.ofertas[0]?.oferta);
  const indiceMin = (valores: Array<number | undefined>) => {
    let mejor = -1;
    valores.forEach((v, i) => {
      if (v !== undefined && (mejor < 0 || v < valores[mejor]!)) mejor = i;
    });
    return mejor >= 0 && valores.filter((v) => v !== undefined).length > 1 ? mejor : undefined;
  };
  const dimensiones = new Set(fichas.map((f) => unidadBaseDe(f.producto.unidadCodigo).dimension));

  // Atributos: todos los que aparecen en alguno de los productos, en orden
  const atributos = new Map<string, Atributo>();
  for (const f of fichas) for (const a of f.atributos) if (!atributos.has(a.atributo.clave)) atributos.set(a.atributo.clave, a.atributo);

  const filas: FilaComparacion[] = [
    { clave: 'marca', etiqueta: 'Marca', valores: fichas.map((f) => f.marca ?? '—') },
    { clave: 'categoria', etiqueta: 'Categoría', valores: fichas.map((f) => f.ruta.split(' > ').pop() ?? '') },
    { clave: 'contenido', etiqueta: 'Contenido', valores: fichas.map((f) => formatoContenido(f.producto.contenido, f.producto.unidadCodigo)) },
    {
      clave: 'precio',
      etiqueta: 'Mejor precio',
      valores: mejorPrecio.map((o) => (o ? formatoPesos(o.precio) : 'Sin precio')),
      mejor: indiceMin(mejorPrecio.map((o) => o?.precio)),
    },
    {
      clave: 'precio_unidad',
      etiqueta: 'Precio por unidad',
      valores: mejorPrecio.map((o) => (o ? formatoPrecioUnidad(o.precioUnidadBase, o.unidadCodigo) : '—')),
      mejor: dimensiones.size === 1 ? indiceMin(mejorPrecio.map((o) => o?.precioUnidadBase)) : undefined,
    },
    { clave: 'donde', etiqueta: 'Más barato en', valores: fichas.map((f) => f.ofertas[0]?.local.nombre ?? '—') },
    { clave: 'locales', etiqueta: 'Locales que lo venden', valores: fichas.map((f) => String(f.ofertas.length)) },
    ...[...atributos.values()].map((a) => ({
      clave: `atr:${a.clave}`,
      etiqueta: a.nombre,
      valores: fichas.map((f) => formatoValorAtributo(a, f.producto.atributos[a.clave])),
    })),
  ];

  return (
    <div className="obx-panel">
      <Typography.Title level={4}>Comparar productos</Typography.Title>
      {dimensiones.size > 1 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Estos productos se venden en unidades distintas (por ejemplo litros y kilos), así que el precio por unidad no se puede comparar entre todos."
        />
      )}
      <Table<FilaComparacion>
        rowKey="clave"
        pagination={false}
        bordered
        scroll={{ x: true }}
        dataSource={filas}
        columns={[
          { title: '', dataIndex: 'etiqueta', width: 180, fixed: 'left', render: (t) => <b>{t}</b> },
          ...fichas.map((f, i) => ({
            title: (
              <div>
                <Link href={`/producto/${f.producto.id}`}>{f.producto.nombre}</Link> <EtiquetaProducto estado={f.producto.estado} />
                <div>
                  <Button size="small" type="link" style={{ paddingLeft: 0 }} onClick={() => quitar(f.producto.id)}>
                    Quitar
                  </Button>
                </div>
              </div>
            ),
            key: String(f.producto.id),
            width: 240,
            onCell: (fila: FilaComparacion) => {
              const distintos = new Set(fila.valores).size > 1;
              return { className: fila.mejor === i ? 'obx-mejor' : distintos && fila.clave.startsWith('atr:') ? 'obx-distinta' : '' };
            },
            render: (_: unknown, fila: FilaComparacion) => (fila.mejor === i ? <b>{fila.valores[i]}</b> : fila.valores[i]),
          })),
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 8 }}>
        En verde, el más conveniente. En amarillo, las características que cambian entre productos.
      </Typography.Paragraph>
      <Button onClick={vaciar}>Vaciar comparador</Button>
    </div>
  );
}
