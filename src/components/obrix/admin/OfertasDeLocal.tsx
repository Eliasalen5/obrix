'use client';

import { useMemo, useState } from 'react';
import { Alert, Button, Input, Table, Typography } from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from './api';
import { useConsulta } from '../useConsulta';
import { obrixLocalApi, type OfertaDetallada } from '@/lib/api/obrixLocalClient';
import { obrixAdminApi } from '@/lib/api/obrixAdminClient';
import { EditorOferta, type BuscarProductos } from '../EditorOferta';
import { EtiquetaOferta, EtiquetaProducto, fecha } from '../comunes';
import { formatoContenido, formatoPesos } from '@/lib/obrix/dominio/unidades';
import { normalizarTexto } from '@/lib/obrix/dominio/normalizar';

const buscarEnCatalogo: BuscarProductos = async (texto) => {
  const r = await obrixAdminApi.listarProductos({ texto });
  if (!r.ok) return [];
  return r.data.slice(0, 40).map((p) => ({
    value: p.producto.id,
    label: `${p.producto.nombre}${p.marca ? ` · ${p.marca}` : ''} · ${formatoContenido(p.producto.contenido, p.producto.unidadCodigo)} — ${p.ruta}`,
  }));
};

/** Admin: los productos (ofertas) de un local, con todo editable, incluido a qué producto del catálogo apuntan. */
export default function OfertasDeLocal() {
  const { id } = useParams<{ id: string }>();
  const localId = Number(id);
  const [version, setVersion] = useState(0);
  const { datos, cargando, error } = useConsulta(() => obrixLocalApi(localId).ofertasDelLocal(), [localId, version]);
  const local = useConsulta(() => obrixAdminApi.obtenerLocales(), []);
  const nombreLocal = local.datos?.find((l) => l.id === localId)?.nombre;
  const [texto, setTexto] = useState('');
  const [editando, setEditando] = useState<OfertaDetallada | null>(null);

  const filas = useMemo(() => {
    const t = normalizarTexto(texto);
    return (datos ?? []).filter(
      (f) => !t || normalizarTexto(`${f.oferta.codigoLocal} ${f.oferta.nombreOriginal} ${f.producto?.nombre ?? ''} ${f.marca ?? ''}`).includes(t),
    );
  }, [datos, texto]);

  if (!Number.isInteger(localId) || localId <= 0) return <Alert type="error" showIcon message="Local inválido" />;

  return (
    <div>
      <Typography.Paragraph style={{ marginBottom: 4 }}>
        <Link href="/dashboard/locales">← Locales</Link>
      </Typography.Paragraph>
      <Typography.Title level={3} style={{ marginTop: 0 }}>
        Productos de {nombreLocal ?? 'el local'} ({datos?.length ?? 0})
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        Corregí lo que cargó el comercio y, si hace falta, cambiá el producto del catálogo al que apunta cada oferta.
      </Typography.Paragraph>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
      <Input.Search placeholder="Buscar por código, nombre o marca" allowClear style={{ width: 320, marginBottom: 12 }} onChange={(e) => setTexto(e.target.value)} />
      <Table<OfertaDetallada>
        rowKey={(f) => f.oferta.id}
        size="small"
        loading={cargando && !datos}
        dataSource={filas}
        pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
        scroll={{ x: 1300 }}
        columns={[
          { title: 'Código', dataIndex: ['oferta', 'codigoLocal'], width: 110 },
          { title: 'Producto', dataIndex: ['oferta', 'nombreOriginal'], width: 260 },
          {
            title: 'Catálogo',
            width: 280,
            render: (_, f) =>
              f.producto ? (
                <>
                  <Link href={`/producto/${f.producto.id}`}>{f.producto.nombre}</Link> <EtiquetaProducto estado={f.producto.estado} />
                </>
              ) : (
                <span style={{ opacity: 0.65 }}>Sin producto del catálogo</span>
              ),
          },
          { title: 'Marca', dataIndex: 'marca', width: 120, render: (m) => m ?? '—' },
          { title: 'Contenido', width: 110, render: (_, f) => formatoContenido(f.oferta.cantidad, f.oferta.unidadCodigo) },
          { title: 'Precio', width: 110, align: 'right', render: (_, f) => formatoPesos(f.oferta.precio) },
          { title: 'Estado', width: 190, render: (_, f) => <EtiquetaOferta oferta={f.oferta} tienePendiente={!!f.sugerenciaPendiente} /> },
          { title: 'Actualizado', width: 110, render: (_, f) => fecha(f.oferta.actualizadoAt) },
          {
            title: '',
            width: 80,
            render: (_, f) => (
              <Button size="small" type="primary" ghost onClick={() => setEditando(f)}>
                Editar
              </Button>
            ),
          },
        ]}
      />
      {editando && <EditorOferta fila={editando} titulo="Editar producto del local" buscar={buscarEnCatalogo} guardarOferta={api.actualizarOferta} onCerrar={() => setEditando(null)} onGuardado={() => setVersion((v) => v + 1)} />}
    </div>
  );
}
