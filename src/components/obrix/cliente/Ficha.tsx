'use client';

import { Alert, Breadcrumb, Button, Card, Col, Descriptions, Empty, List, Result, Row, Space, Table, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { obrixLecturaApi as api } from '@/lib/api/obrixLecturaClient';
import { useConsulta } from '../useConsulta';
import { BotonComparar, EtiquetaProducto, fecha } from '../comunes';
import { formatoValorAtributo } from '@/lib/obrix/dominio/catalogo';
import { formatoContenido, formatoPesos, formatoPrecioUnidad } from '@/lib/obrix/dominio/unidades';

export default function Ficha({ id }: { id: number }) {
  const router = useRouter();
  const navegar = (destino: string | number) => (typeof destino === 'number' ? router.back() : router.push(destino));
  const { datos: ficha, cargando, error, status } = useConsulta(() => api.obtenerFicha(id), [id]);
  const { datos: alternativas } = useConsulta(() => api.obtenerAlternativas(id), [id]);

  if (cargando && !ficha) return null;
  if (error && status !== 404) return <Alert type="error" showIcon message={error} />;
  if (!ficha)
    return (
      <div className="obx-panel">
        <Result status="404" title="Este producto ya no está en el catálogo" extra={<Button onClick={() => navegar('/ofertas')}>Ir a la búsqueda</Button>} />
      </div>
    );

  const { producto, marca, ruta, atributos, ofertas } = ficha;
  const mejor = ofertas[0];
  const conValor = atributos.filter((a) => a.valor !== undefined && a.valor !== '');

  return (
    <>
      <Breadcrumb
        style={{ marginBottom: 12 }}
        items={[{ title: <a onClick={() => navegar(-1)}>Volver</a> }, ...ruta.split(' > ').map((r) => ({ title: r }))]}
      />
      <div className="obx-panel" style={{ marginBottom: 16 }}>
        <Row gutter={24}>
          <Col xs={24} md={14}>
            <Space align="start" wrap>
              <Typography.Title level={3} style={{ margin: 0 }}>
                {producto.nombre}
              </Typography.Title>
              <EtiquetaProducto estado={producto.estado} />
            </Space>
            <Typography.Paragraph type="secondary" style={{ marginTop: 4 }}>
              {marca ?? 'Sin marca'} · {formatoContenido(producto.contenido, producto.unidadCodigo)}
              {producto.gtin ? ` · Código de barras ${producto.gtin}` : ''}
            </Typography.Paragraph>
            {producto.estado === 'provisorio' && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                message="Producto sin revisar"
                description="Lo cargó un local y todavía no se verificó. Los datos pueden estar incompletos y no se compara con productos equivalentes."
              />
            )}
            <Descriptions size="small" column={{ xs: 1, sm: 2 }} bordered title="Características">
              {conValor.length ? (
                conValor.map(({ atributo, valor }) => (
                  <Descriptions.Item key={atributo.id} label={atributo.nombre}>
                    {formatoValorAtributo(atributo, valor)}
                  </Descriptions.Item>
                ))
              ) : (
                <Descriptions.Item label="Características">Sin datos cargados</Descriptions.Item>
              )}
            </Descriptions>
          </Col>
          <Col xs={24} md={10}>
            <Card>
              {mejor ? (
                <>
                  <div className="obx-sec">Mejor precio</div>
                  <div style={{ fontSize: 28, fontWeight: 600 }}>{formatoPesos(mejor.oferta.precio)}</div>
                  <div className="obx-sec">
                    {formatoPrecioUnidad(mejor.oferta.precioUnidadBase, mejor.oferta.unidadCodigo)} · en {mejor.local.nombre}
                  </div>
                  <div className="obx-sec" style={{ marginBottom: 12 }}>
                    Precios con IVA incluido, según la última carga de cada local.
                  </div>
                </>
              ) : (
                <Empty description="Ningún local lo vende en este momento" />
              )}
              <BotonComparar productoId={producto.id} size="middle" />
            </Card>
          </Col>
        </Row>
      </div>

      <div className="obx-panel" style={{ marginBottom: 16 }}>
        <Typography.Title level={5}>Precios por local ({ofertas.length})</Typography.Title>
        <Table
          rowKey={(o) => o.oferta.id}
          size="middle"
          pagination={false}
          dataSource={ofertas}
          rowClassName={(_, i) => (i === 0 && ofertas.length > 1 ? 'obx-mejor' : '')}
          columns={[
            {
              title: 'Local',
              render: (_, o) => (
                <>
                  <div>{o.local.nombre}</div>
                  <div className="obx-sec">
                    {[o.local.direccion, o.local.zona].filter(Boolean).join(' · ')}
                  </div>
                </>
              ),
            },
            { title: 'Como lo publica', render: (_, o) => <span className="obx-sec">{o.oferta.nombreOriginal}</span> },
            { title: 'Contenido', width: 110, render: (_, o) => formatoContenido(o.oferta.cantidad, o.oferta.unidadCodigo) },
            {
              title: 'Precio',
              width: 160,
              render: (_, o) => (
                <Space direction="vertical" size={0}>
                  <b>{formatoPesos(o.oferta.precio)}</b>
                  {o.oferta.precioAnterior && o.oferta.precioAnterior !== o.oferta.precio && (
                    <span className="obx-sec">antes {formatoPesos(o.oferta.precioAnterior)}</span>
                  )}
                </Space>
              ),
            },
            { title: 'Por unidad', width: 140, render: (_, o) => formatoPrecioUnidad(o.oferta.precioUnidadBase, o.oferta.unidadCodigo) },
            { title: 'Actualizado', width: 110, render: (_, o) => fecha(o.oferta.actualizadoAt) },
            { title: '', width: 120, render: (_, __, i) => (i === 0 && ofertas.length > 1 ? <Tag color="green">Más barato</Tag> : null) },
          ]}
        />
      </div>

      <div className="obx-panel">
        <Typography.Title level={5}>Alternativas equivalentes</Typography.Title>
        <Typography.Paragraph type="secondary">
          Productos de la misma categoría con las mismas características principales, ordenados por precio por unidad.
        </Typography.Paragraph>
        {alternativas?.length ? (
          <List
            dataSource={alternativas.slice(0, 8)}
            renderItem={(r) => (
              <List.Item actions={[<BotonComparar key="c" productoId={r.producto.id} />]}>
                <List.Item.Meta
                  title={<Link href={`/producto/${r.producto.id}`}>{r.producto.nombre}</Link>}
                  description={`${r.marca ?? 'Sin marca'} · ${formatoContenido(r.producto.contenido, r.producto.unidadCodigo)} · en ${r.cantidadLocales} ${r.cantidadLocales === 1 ? 'local' : 'locales'}`}
                />
                <div style={{ textAlign: 'right' }}>
                  <div>{formatoPrecioUnidad(r.precioUnidadBaseMin, r.producto.unidadCodigo)}</div>
                  <div className="obx-sec">desde {formatoPesos(r.precioMin)}</div>
                </div>
              </List.Item>
            )}
          />
        ) : (
          <Typography.Text type="secondary">
            {producto.estado === 'provisorio' ? 'Se muestran cuando el producto esté revisado.' : 'No hay alternativas equivalentes cargadas.'}
          </Typography.Text>
        )}
      </div>
    </>
  );
}
