'use client';

import { useState } from 'react';
import { App, Button, Card, Col, Form, Input, Modal, Popconfirm, Row, Select, Space, Table, Tag, Typography } from 'antd';
import { api, cruda, useConsulta } from './api';
import { mensajeDeError } from '../comunes';
import type { Marca, Sinonimo } from '@/lib/obrix/dominio/tipos';

function ModalSinonimo({ sinonimo, onCerrar }: { sinonimo: Sinonimo | null; onCerrar: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  return (
    <Modal
      open
      title={sinonimo ? 'Editar sinónimo' : 'Nuevo sinónimo'}
      okText="Guardar"
      cancelText="Cancelar"
      onCancel={onCerrar}
      destroyOnClose
      onOk={async () => {
        const v = await form.validateFields();
        try {
          await api.guardarSinonimo(sinonimo?.id ?? null, v);
          message.success('Sinónimo guardado.');
          onCerrar();
        } catch (e) {
          message.error(mensajeDeError(e));
        }
      }}
    >
      <Form form={form} layout="vertical" initialValues={sinonimo ?? { tipo: 'generico' }}>
        <Form.Item name="termino" label="Cuando el cliente busca" rules={[{ required: true, message: 'Falta el término.' }]}>
          <Input placeholder="Ej.: taco" />
        </Form.Item>
        <Form.Item name="equivaleA" label="Buscar también" rules={[{ required: true, message: 'Falta el equivalente.' }]}>
          <Input placeholder="Ej.: tarugo" />
        </Form.Item>
        <Form.Item name="tipo" label="Tipo">
          <Select
            options={[
              { value: 'generico', label: 'Otra forma de decir lo mismo' },
              { value: 'marca_como_generico', label: 'Marca que se usa como nombre común (Durlock, Fischer...)' },
            ]}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function ModalMarca({ marca, onCerrar }: { marca: Marca | null; onCerrar: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  return (
    <Modal
      open
      title={marca ? 'Editar marca' : 'Nueva marca'}
      okText="Guardar"
      cancelText="Cancelar"
      onCancel={onCerrar}
      destroyOnClose
      onOk={async () => {
        const v = await form.validateFields();
        try {
          await api.guardarMarca(marca?.id ?? null, { nombre: v.nombre, alias: v.alias ?? [] });
          message.success('Marca guardada.');
          onCerrar();
        } catch (e) {
          message.error(mensajeDeError(e));
        }
      }}
    >
      <Form form={form} layout="vertical" initialValues={marca ?? { alias: [] }}>
        <Form.Item name="nombre" label="Nombre" rules={[{ required: true, message: 'Falta el nombre.' }]}>
          <Input />
        </Form.Item>
        <Form.Item name="alias" label="Otras formas de escribirla" tooltip="Como aparece en las listas de los locales. Se usa para reconocer la marca al importar.">
          <Select mode="tags" placeholder="Escribí y apretá Enter" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

export default function SinonimosMarcas() {
  const { message } = App.useApp();
  const { datos: sinonimos } = useConsulta(() => cruda.obtenerSinonimos(), []);
  const { datos: marcas } = useConsulta(() => cruda.obtenerMarcas(), []);
  const [editSin, setEditSin] = useState<Sinonimo | null | 'nuevo'>(null);
  const [editMarca, setEditMarca] = useState<Marca | null | 'nueva'>(null);
  const [filtroMarca, setFiltroMarca] = useState('');

  return (
    <Row gutter={16}>
      <Col xs={24} lg={12}>
        <Card
          title="Sinónimos de búsqueda"
          extra={
            <Button size="small" type="primary" onClick={() => setEditSin('nuevo')}>
              Agregar
            </Button>
          }
        >
          <Typography.Paragraph type="secondary">Cuando un cliente busca el término, la búsqueda incluye también su equivalente.</Typography.Paragraph>
          <Table
            rowKey="id"
            size="small"
            dataSource={(sinonimos ?? []).slice().sort((a, b) => a.termino.localeCompare(b.termino))}
            pagination={{ pageSize: 15, showSizeChanger: false }}
            columns={[
              { title: 'Término', dataIndex: 'termino' },
              { title: 'Equivale a', dataIndex: 'equivaleA' },
              { title: 'Tipo', width: 110, render: (_, s) => (s.tipo === 'generico' ? <Tag>Genérico</Tag> : <Tag color="purple">Marca</Tag>) },
              {
                title: '',
                width: 140,
                render: (_, s) => (
                  <Space>
                    <Button size="small" onClick={() => setEditSin(s)}>
                      Editar
                    </Button>
                    <Popconfirm title="¿Borrar el sinónimo?" okText="Borrar" cancelText="Cancelar" onConfirm={() => api.eliminarSinonimo(s.id)}>
                      <Button size="small" danger>
                        Borrar
                      </Button>
                    </Popconfirm>
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={12}>
        <Card
          title="Marcas"
          extra={
            <Button size="small" type="primary" onClick={() => setEditMarca('nueva')}>
              Agregar
            </Button>
          }
        >
          <Input.Search placeholder="Buscar marca" allowClear style={{ marginBottom: 12 }} onChange={(e) => setFiltroMarca(e.target.value.toLowerCase())} />
          <Table
            rowKey="id"
            size="small"
            dataSource={(marcas ?? [])
              .filter((m) => !filtroMarca || [m.nombre, ...m.alias].some((x) => x.toLowerCase().includes(filtroMarca)))
              .sort((a, b) => a.nombre.localeCompare(b.nombre))}
            pagination={{ pageSize: 15, showSizeChanger: false }}
            columns={[
              { title: 'Marca', dataIndex: 'nombre', width: 160 },
              { title: 'Otras formas', render: (_, m) => <span className="obx-sec">{m.alias.join(' · ') || '—'}</span> },
              {
                title: '',
                width: 140,
                render: (_, m) => (
                  <Space>
                    <Button size="small" onClick={() => setEditMarca(m)}>
                      Editar
                    </Button>
                    <Popconfirm
                      title="¿Borrar la marca?"
                      okText="Borrar"
                      cancelText="Cancelar"
                      onConfirm={() => api.eliminarMarca(m.id).catch((e) => message.error(mensajeDeError(e)))}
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
        </Card>
      </Col>
      {editSin && <ModalSinonimo sinonimo={editSin === 'nuevo' ? null : editSin} onCerrar={() => setEditSin(null)} />}
      {editMarca && <ModalMarca marca={editMarca === 'nueva' ? null : editMarca} onCerrar={() => setEditMarca(null)} />}
    </Row>
  );
}
