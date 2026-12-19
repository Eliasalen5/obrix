'use client';

import { useState } from 'react';
import { App, Button, Col, Drawer, Form, Input, InputNumber, Row, Select, Space, Typography } from 'antd';
import type { OfertaDetallada } from '@/lib/api/obrixLocalClient';
import type { Id } from '@/lib/obrix/dominio/tipos';
import { SelectorStock } from './comercio/CargarProducto';
import { CampoContenido } from './comercio/Formularios';
import { mensajeDeError } from './comunes';

interface Valores {
  codigoLocal: string;
  nombreOriginal: string;
  precio: number;
  presentacion?: string | null;
  cantidad: number;
  unidadCodigo: string;
  stock: boolean | null;
  productoId: Id | null;
}

/** Elige el producto del catálogo al que apunta la oferta: busca por nombre, marca o GTIN. */
function SelectorProducto({ value, onChange, actual, buscar: buscarProductos }: { value?: Id | null; onChange?: (v: Id | null) => void; actual: { id: Id; etiqueta: string } | null; buscar: BuscarProductos }) {
  const [opciones, setOpciones] = useState<{ value: Id; label: string }[]>(actual ? [{ value: actual.id, label: actual.etiqueta }] : []);
  const [buscando, setBuscando] = useState(false);

  const buscar = async (texto: string) => {
    if (texto.trim().length < 3) return;
    setBuscando(true);
    try {
      setOpciones(await buscarProductos(texto));
    } catch {
      setOpciones([]);
    } finally {
      setBuscando(false);
    }
  };

  return (
    <Select<Id | null>
      showSearch
      allowClear
      value={value ?? null}
      onChange={(v) => onChange?.(v ?? null)}
      filterOption={false}
      onSearch={buscar}
      loading={buscando}
      options={opciones}
      placeholder="Escribí para buscar en el catálogo"
      notFoundContent="Escribí al menos 3 letras"
    />
  );
}

export type BuscarProductos = (texto: string) => Promise<{ value: Id; label: string }[]>;
export type CambiosOferta = {
  codigoLocal: string;
  nombreOriginal: string;
  precio: number;
  presentacion: string | null;
  cantidad: number;
  unidadCodigo: string;
  stock: boolean | null;
  productoId: Id | null;
};

/** Edita todos los datos de una oferta y el producto del catálogo al que apunta. Lo usan el comercio y el admin. */
export function EditorOferta({
  fila,
  titulo,
  buscar,
  guardarOferta,
  onCerrar,
  onGuardado,
}: {
  fila: OfertaDetallada;
  titulo: string;
  buscar: BuscarProductos;
  guardarOferta: (ofertaId: Id, cambios: CambiosOferta) => Promise<unknown>;
  onCerrar: () => void;
  onGuardado: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Valores>();
  const [guardando, setGuardando] = useState(false);
  const { oferta, producto, marca } = fila;
  const inicial: Valores = {
    codigoLocal: oferta.codigoLocal,
    nombreOriginal: oferta.nombreOriginal,
    precio: oferta.precio,
    presentacion: oferta.presentacion ?? '',
    cantidad: oferta.cantidad,
    unidadCodigo: oferta.unidadCodigo,
    stock: oferta.stock,
    productoId: oferta.productoId,
  };

  const guardar = async (v: Valores) => {
    setGuardando(true);
    try {
      await guardarOferta(oferta.id, {
        codigoLocal: v.codigoLocal,
        nombreOriginal: v.nombreOriginal,
        precio: v.precio,
        presentacion: v.presentacion?.trim() ? v.presentacion.trim() : null,
        cantidad: v.cantidad,
        unidadCodigo: v.unidadCodigo,
        stock: v.stock,
        productoId: v.productoId,
      });
      message.success('Oferta guardada.');
      onGuardado();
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
      width={640}
      title={titulo}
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
      <Form form={form} layout="vertical" initialValues={inicial} onFinish={guardar}>
        <Typography.Title level={5} style={{ marginTop: 0 }}>Producto del catálogo</Typography.Title>
        <Form.Item name="productoId" extra="Si la oferta está apuntando al producto equivocado, elegí el correcto. Con la X queda sin producto y deja de salir en la Consola.">
          <SelectorProducto buscar={buscar} actual={producto ? { id: producto.id, etiqueta: `${producto.nombre}${marca ? ` · ${marca}` : ''}` } : null} />
        </Form.Item>

        <Typography.Title level={5}>Datos de la oferta</Typography.Title>
        <Row gutter={12}>
          <Col xs={24} sm={8}>
            <Form.Item name="codigoLocal" label="Código del local" rules={[{ required: true, message: 'Falta el código.' }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} sm={16}>
            <Form.Item name="nombreOriginal" label="Nombre como lo vende el local" rules={[{ required: true, message: 'Falta el nombre.' }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="precio" label="Precio (con IVA)" rules={[{ required: true, message: 'Falta el precio.' }]}>
              <InputNumber style={{ width: '100%' }} min={0.01} prefix="$" decimalSeparator="," />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="presentacion" label="Presentación">
              <Input placeholder="Ej.: Balde" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="stock" label="¿Hay stock?">
              <SelectorStock />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <CampoContenido />
          </Col>
        </Row>
      </Form>
    </Drawer>
  );
}

