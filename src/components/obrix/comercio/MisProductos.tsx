'use client';

import { useMemo, useState } from 'react';
import { Alert, App, Button, Input, InputNumber, Popconfirm, Select, Space, Table, Typography } from 'antd';
import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, cruda } from './api';
import { useConsulta } from '../useConsulta';
import { SelectorStock } from './CargarProducto';
import { EtiquetaOferta, EtiquetaProducto, fecha, mensajeDeError } from '../comunes';
import { EditorOferta, type BuscarProductos } from '../EditorOferta';
import type { OfertaDetallada } from '@/lib/api/obrixLocalClient';
import { formatoContenido, formatoPesos, formatoPrecioUnidad } from '@/lib/obrix/dominio/unidades';
import { normalizarTexto } from '@/lib/obrix/dominio/normalizar';
import type { Id } from '@/lib/obrix/dominio/tipos';

type Filtro = 'todas' | 'revision' | 'no_incluidas' | 'sin_revisar';

function PrecioEditable({ ofertaId, precio, alCambiar }: { ofertaId: Id; precio: number; alCambiar: () => void }) {
  const { message } = App.useApp();
  const [editando, setEditando] = useState(false);
  const [valor, setValor] = useState<number | null>(precio);
  if (!editando)
    return (
      <Space>
        {formatoPesos(precio)}
        <Button
          size="small"
          type="link"
          onClick={() => {
            setValor(precio);
            setEditando(true);
          }}
        >
          Cambiar
        </Button>
      </Space>
    );
  const guardar = async () => {
    if (!valor || valor <= 0) return message.error('El precio tiene que ser mayor a cero.');
    try {
      await api.actualizarOferta(ofertaId, { precio: valor });
      message.success('Precio actualizado.');
      setEditando(false);
      alCambiar();
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };
  return (
    <Space.Compact>
      <InputNumber autoFocus value={valor} onChange={setValor} min={0.01} decimalSeparator="," prefix="$" style={{ width: 140 }} onPressEnter={guardar} />
      <Button type="primary" onClick={guardar}>
        Guardar
      </Button>
      <Button onClick={() => setEditando(false)}>Cancelar</Button>
    </Space.Compact>
  );
}

const buscarEnCatalogo: BuscarProductos = async (texto) => {
  const parecidos = await api.buscarParecidos(texto);
  return parecidos.map((p) => ({
    value: p.producto.id,
    label: `${p.producto.nombre}${p.marca ? ` · ${p.marca}` : ''} · ${formatoContenido(p.producto.contenido, p.producto.unidadCodigo)}`,
  }));
};

export default function MisProductos() {
  const { message } = App.useApp();
  const router = useRouter();
  const navegar = (destino: string) => router.push(destino);
  const [version, setVersion] = useState(0);
  const recargar = () => setVersion((v) => v + 1);
  const { datos, cargando, error } = useConsulta(() => cruda.ofertasDelLocal(), [version]);
  const [texto, setTexto] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [editando, setEditando] = useState<OfertaDetallada | null>(null);

  const filas = useMemo(() => {
    const t = normalizarTexto(texto);
    return (datos ?? []).filter((f) => {
      if (t && !normalizarTexto(`${f.oferta.codigoLocal} ${f.oferta.nombreOriginal} ${f.producto?.nombre ?? ''} ${f.marca ?? ''}`).includes(t))
        return false;
      if (filtro === 'revision') return !!f.sugerenciaPendiente;
      if (filtro === 'no_incluidas') return !f.oferta.enUltimaLista;
      if (filtro === 'sin_revisar') return f.producto?.estado === 'provisorio';
      return true;
    });
  }, [datos, texto, filtro]);

  const enRevision = (datos ?? []).filter((f) => f.sugerenciaPendiente).length;
  const noIncluidas = (datos ?? []).filter((f) => !f.oferta.enUltimaLista).length;

  if (error) return <Alert type="error" showIcon message={error} />;

  return (
    <div className="obx-panel">
      <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }} wrap>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Mis productos ({datos?.length ?? 0})
        </Typography.Title>
        <Space>
          <Button icon={<UploadOutlined />} onClick={() => navegar('/comercio/importar')}>
            Importar Excel
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => navegar('/comercio/cargar')}>
            Cargar producto
          </Button>
        </Space>
      </Space>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input.Search placeholder="Buscar por código, nombre o marca" allowClear style={{ width: 320 }} onChange={(e) => setTexto(e.target.value)} />
        <Select<Filtro>
          value={filtro}
          onChange={setFiltro}
          style={{ width: 280 }}
          options={[
            { value: 'todas', label: 'Todos' },
            { value: 'revision', label: `En revisión (${enRevision})` },
            { value: 'no_incluidas', label: `No incluidos en la última lista (${noIncluidas})` },
            { value: 'sin_revisar', label: 'Productos sin revisar' },
          ]}
        />
      </Space>
      <Table
        rowKey={(f) => f.oferta.id}
        loading={cargando && !datos}
        dataSource={filas}
        size="middle"
        scroll={{ x: 1500 }}
        pagination={{ pageSize: 20, showSizeChanger: false }}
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
                <span className="obx-sec">Sin producto del catálogo</span>
              ),
          },
          { title: 'Marca', dataIndex: 'marca', width: 120, render: (m) => m ?? '—' },
          { title: 'Contenido', width: 110, render: (_, f) => formatoContenido(f.oferta.cantidad, f.oferta.unidadCodigo) },
          {
            title: 'Precio',
            width: 260,
            sorter: (a, b) => a.oferta.precio - b.oferta.precio,
            render: (_, f) => <PrecioEditable ofertaId={f.oferta.id} precio={f.oferta.precio} alCambiar={recargar} />,
          },
          {
            title: 'Por unidad',
            width: 130,
            render: (_, f) => <span className="obx-sec">{formatoPrecioUnidad(f.oferta.precioUnidadBase, f.oferta.unidadCodigo)}</span>,
          },
          {
            title: 'Stock',
            width: 150,
            render: (_, f) => (
              <div style={{ width: 140 }}>
                <SelectorStock
                  value={f.oferta.stock}
                  onChange={(stock) =>
                    api
                      .actualizarOferta(f.oferta.id, { stock })
                      .then(() => {
                        message.success('Stock actualizado.');
                        recargar();
                      })
                      .catch((e) => message.error(mensajeDeError(e)))
                  }
                />
              </div>
            ),
          },
          { title: 'Estado', width: 190, render: (_, f) => <EtiquetaOferta oferta={f.oferta} tienePendiente={!!f.sugerenciaPendiente} /> },
          { title: 'Actualizado', width: 110, render: (_, f) => fecha(f.oferta.actualizadoAt) },
          {
            title: '',
            width: 150,
            render: (_, f) => (
              <Space size={0}>
              <Button size="small" type="link" onClick={() => setEditando(f)}>
                Editar
              </Button>
              <Popconfirm
                title="¿Dejás de vender este producto?"
                description="Se quita de tu lista y de la búsqueda."
                okText="Quitar"
                cancelText="Cancelar"
                onConfirm={async () => {
                  try {
                    await api.eliminarOferta(f.oferta.id);
                    message.success('Producto quitado de tu lista.');
                    recargar();
                  } catch (e) {
                    message.error(mensajeDeError(e));
                  }
                }}
              >
                <Button size="small" danger type="link">
                  Quitar
                </Button>
              </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      {editando && (
        <EditorOferta
          fila={editando}
          titulo="Editar producto"
          buscar={buscarEnCatalogo}
          guardarOferta={api.actualizarOferta}
          onCerrar={() => setEditando(null)}
          onGuardado={recargar}
        />
      )}
    </div>
  );
}
