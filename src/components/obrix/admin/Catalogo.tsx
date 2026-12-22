'use client';

import { useState } from 'react';
import { App, Button, Drawer, Form, Input, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import Link from 'next/link';
import { api, cruda, useConsulta } from './api';
import { EtiquetaProducto, mensajeDeError } from '../comunes';
import { CamposProducto, productoAValores, SelectorCategoria, valoresAProducto, type ValoresProducto } from './Formularios';
import { formatoContenido } from '@/lib/obrix/dominio/unidades';
import type { EstadoProducto, Id, Producto } from '@/lib/obrix/dominio/tipos';

export function EditorProducto({ producto, onCerrar }: { producto: Producto | null; onCerrar: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<ValoresProducto & { estado: EstadoProducto }>();
  const [guardando, setGuardando] = useState(false);
  const iniciales = producto ? { ...productoAValores(producto), estado: producto.estado } : { cantidad: 1, unidadCodigo: 'C62', estado: 'aprobado' as const };

  const guardar = async (v: ValoresProducto & { estado: EstadoProducto }) => {
    setGuardando(true);
    try {
      await api.guardarProducto(producto?.id ?? null, { ...valoresAProducto(v), estado: v.estado });
      message.success('Producto guardado.');
      onCerrar();
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Drawer
      open
      width={720}
      title={producto ? 'Editar producto' : 'Producto nuevo'}
      onClose={onCerrar}
      destroyOnClose
      extra={
        <Space>
          <Button onClick={onCerrar}>Cancelar</Button>
          <Button type="primary" loading={guardando} onClick={() => form.submit()}>
            Guardar
          </Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical" initialValues={iniciales} onFinish={guardar}>
        <CamposProducto />
        <Form.Item name="estado" label="Estado" style={{ maxWidth: 260 }}>
          <Select
            options={[
              { value: 'aprobado', label: 'Aprobado' },
              { value: 'provisorio', label: 'Sin revisar' },
            ]}
          />
        </Form.Item>
        {producto && producto.textosAlternativos.length > 0 && (
          <>
            <Typography.Title level={5}>Cómo lo nombran los locales</Typography.Title>
            <Typography.Paragraph type="secondary">{producto.textosAlternativos.join(' · ')}</Typography.Paragraph>
          </>
        )}
      </Form>
    </Drawer>
  );
}

export default function Catalogo() {
  const { message } = App.useApp();
  const [texto, setTexto] = useState('');
  const [categoriaId, setCategoriaId] = useState<Id | null>(null);
  const [estado, setEstado] = useState<EstadoProducto | null>(null);
  const [editando, setEditando] = useState<Producto | null | 'nuevo'>(null);
  const { datos, cargando } = useConsulta(() => cruda.listarProductos({ texto, categoriaId, estado }), [texto, categoriaId, estado]);

  return (
    <div className="obx-panel">
      <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 16 }} wrap>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Catálogo maestro ({datos?.length ?? 0})
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditando('nuevo')}>
          Agregar producto
        </Button>
      </Space>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input.Search placeholder="Nombre, marca o código de barras" allowClear style={{ width: 300 }} onChange={(e) => setTexto(e.target.value)} />
        <div style={{ width: 280 }}>
          <SelectorCategoria soloHojas={false} value={categoriaId ?? undefined} onChange={(v: Id | undefined) => setCategoriaId(v ?? null)} placeholder="Todas las categorías" />
        </div>
        <Select
          allowClear
          placeholder="Todos los estados"
          style={{ width: 180 }}
          value={estado ?? undefined}
          onChange={(v) => setEstado(v ?? null)}
          options={[
            { value: 'aprobado', label: 'Aprobados' },
            { value: 'provisorio', label: 'Sin revisar' },
          ]}
        />
      </Space>
      <Table
        rowKey={(p) => p.producto.id}
        loading={cargando && !datos}
        dataSource={datos ?? []}
        size="middle"
        pagination={{ pageSize: 20, showSizeChanger: false }}
        columns={[
          {
            title: 'Producto',
            render: (_, p) => (
              <Space>
                <Link href={`/producto/${p.producto.id}`}>{p.producto.nombre}</Link>
                <EtiquetaProducto estado={p.producto.estado} />
                {p.faltan.length > 0 && <Tag color="gold">Incompleto: falta {p.faltan.join(', ')}</Tag>}
              </Space>
            ),
          },
          { title: 'Marca', width: 140, render: (_, p) => p.marca ?? '—' },
          { title: 'Categoría', render: (_, p) => <span className="obx-sec">{p.ruta}</span> },
          { title: 'Contenido', width: 110, render: (_, p) => formatoContenido(p.producto.contenido, p.producto.unidadCodigo) },
          { title: 'Código de barras', width: 150, render: (_, p) => p.producto.gtin ?? '—' },
          { title: 'Locales', width: 80, dataIndex: 'ofertas' },
          {
            title: '',
            width: 150,
            render: (_, p) => (
              <Space>
                <Button size="small" onClick={() => setEditando(p.producto)}>
                  Editar
                </Button>
                <Popconfirm
                  title="¿Borrar este producto del catálogo?"
                  okText="Borrar"
                  cancelText="Cancelar"
                  onConfirm={() =>
                    api
                      .eliminarProducto(p.producto.id)
                      .then(() => message.success('Producto borrado.'))
                      .catch((e) => message.error(mensajeDeError(e)))
                  }
                >
                  <Button size="small" danger>
                    Borrar
                  </Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />
      {editando && <EditorProducto producto={editando === 'nuevo' ? null : editando} onCerrar={() => setEditando(null)} />}
    </div>
  );
}
