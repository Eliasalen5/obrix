'use client';

import { useMemo, useState } from 'react';
import { App, Button, Card, Checkbox, Col, Empty, Form, Input, Modal, Popconfirm, Row, Select, Space, Table, Tag, Tree, Typography } from 'antd';
import { api, atributosDeCategoria, cruda, useConsulta } from './api';
import { mensajeDeError } from '../comunes';
import { arbolCategorias } from './Formularios';
import type { Atributo, Categoria, Id, TipoAtributo } from '@/lib/obrix/dominio/tipos';

const TIPOS: Record<TipoAtributo, string> = { numero: 'Número', texto: 'Texto', lista: 'Lista de valores', booleano: 'Sí / No' };
const NIVELES = ['', 'Rubro', 'Familia', 'Categoría'];

type EdicionCategoria = { id: Id | null; padreId: Id | null; nombre: string; etimCodigo: string | null };

function ModalCategoria({ edicion, onCerrar }: { edicion: EdicionCategoria; onCerrar: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ nombre: string; etimCodigo?: string }>();
  return (
    <Modal
      open
      title={edicion.id ? 'Editar categoría' : 'Nueva categoría'}
      okText="Guardar"
      cancelText="Cancelar"
      onCancel={onCerrar}
      onOk={async () => {
        const v = await form.validateFields();
        try {
          await api.guardarCategoria(edicion.id, { nombre: v.nombre, padreId: edicion.padreId, etimCodigo: v.etimCodigo ?? null });
          message.success('Categoría guardada.');
          onCerrar();
        } catch (e) {
          message.error(mensajeDeError(e));
        }
      }}
      destroyOnClose
    >
      <Form form={form} layout="vertical" initialValues={{ nombre: edicion.nombre, etimCodigo: edicion.etimCodigo ?? undefined }}>
        <Form.Item name="nombre" label="Nombre" rules={[{ required: true, message: 'Falta el nombre.' }]}>
          <Input />
        </Form.Item>
        <Form.Item name="etimCodigo" label="Clase ETIM equivalente" tooltip="Opcional. Sirve para intercambiar datos con fabricantes y distribuidores.">
          <Input placeholder="Ej.: EC000361" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function ModalAtributo({ categoriaId, atributo, onCerrar }: { categoriaId: Id; atributo: Atributo | null; onCerrar: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const tipo = Form.useWatch('tipo', form);
  return (
    <Modal
      open
      title={atributo ? 'Editar atributo' : 'Nuevo atributo'}
      okText="Guardar"
      cancelText="Cancelar"
      onCancel={onCerrar}
      width={620}
      onOk={async () => {
        const v = await form.validateFields();
        try {
          await api.guardarAtributo(atributo?.id ?? null, {
            categoriaId,
            clave: v.clave,
            nombre: v.nombre,
            tipo: v.tipo,
            unidad: v.unidad ?? null,
            valores: v.valores ?? null,
            obligatorio: !!v.obligatorio,
            filtrable: !!v.filtrable,
            claveComparacion: !!v.claveComparacion,
          });
          message.success('Atributo guardado.');
          onCerrar();
        } catch (e) {
          message.error(mensajeDeError(e));
        }
      }}
      destroyOnClose
    >
      <Form form={form} layout="vertical" initialValues={atributo ?? { tipo: 'texto', filtrable: true }}>
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="nombre" label="Nombre" rules={[{ required: true, message: 'Falta el nombre.' }]}>
              <Input placeholder="Ej.: Diámetro" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="clave" label="Clave interna" rules={[{ required: true, message: 'Falta la clave.' }]} tooltip="En minúsculas y sin espacios">
              <Input placeholder="Ej.: diametro_mm" disabled={!!atributo} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="tipo" label="Tipo">
              <Select options={Object.entries(TIPOS).map(([value, label]) => ({ value, label }))} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="unidad" label="Unidad" tooltip="Opcional: mm, cm, L, kg...">
              <Input disabled={tipo !== 'numero'} />
            </Form.Item>
          </Col>
        </Row>
        {tipo === 'lista' && (
          <Form.Item name="valores" label="Valores posibles" rules={[{ required: true, message: 'Agregá al menos un valor.' }]}>
            <Select mode="tags" placeholder="Escribí un valor y apretá Enter" />
          </Form.Item>
        )}
        <Form.Item name="obligatorio" valuePropName="checked" style={{ marginBottom: 4 }}>
          <Checkbox>Obligatorio al cargar un producto</Checkbox>
        </Form.Item>
        <Form.Item name="filtrable" valuePropName="checked" style={{ marginBottom: 4 }}>
          <Checkbox>Aparece como filtro en la búsqueda</Checkbox>
        </Form.Item>
        <Form.Item name="claveComparacion" valuePropName="checked">
          <Checkbox>Define productos equivalentes (para mostrar alternativas)</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
}

function marcas(a: Atributo) {
  return (
    <Space size={4} wrap>
      {a.obligatorio && <Tag color="red">Obligatorio</Tag>}
      {a.filtrable && <Tag color="blue">Filtro</Tag>}
      {a.claveComparacion && <Tag color="purple">Equivalencia</Tag>}
    </Space>
  );
}

export default function Categorias() {
  const { message } = App.useApp();
  const { datos: categorias } = useConsulta(() => cruda.obtenerCategorias(), []);
  const [elegida, setElegida] = useState<Id | null>(null);
  const [editCat, setEditCat] = useState<EdicionCategoria | null>(null);
  const [editAtr, setEditAtr] = useState<Atributo | null | 'nuevo'>(null);
  const categoria: Categoria | undefined = categorias?.find((c) => c.id === elegida);
  const { datos: atributosElegida } = useConsulta(
    () => (elegida ? atributosDeCategoria(elegida) : Promise.resolve({ ok: true as const, data: { propios: [] as Atributo[], todos: [] as Atributo[] } })),
    [elegida],
  );
  const propios = atributosElegida?.propios;
  const todos = atributosElegida?.todos;
  const heredados = (todos ?? []).filter((a) => a.categoriaId !== elegida);
  const arbol = useMemo(() => {
    const conv = (n: ReturnType<typeof arbolCategorias>): Array<{ key: Id; title: string; children?: unknown[] }> =>
      n.map((x) => ({ key: x.value, title: x.title, children: x.children ? conv(x.children) : undefined }));
    return conv(arbolCategorias(categorias ?? [], false));
  }, [categorias]);

  return (
    <Row gutter={16}>
      <Col xs={24} md={9}>
        <Card
          title="Árbol de categorías"
          extra={
            <Button size="small" onClick={() => setEditCat({ id: null, padreId: null, nombre: '', etimCodigo: null })}>
              Agregar rubro
            </Button>
          }
        >
          <Tree
            treeData={arbol as never}
            selectedKeys={elegida ? [elegida] : []}
            onSelect={(k) => setElegida((k[0] as Id) ?? null)}
            defaultExpandedKeys={arbol.map((n) => n.key)}
            height={560}
          />
        </Card>
      </Col>
      <Col xs={24} md={15}>
        {!categoria ? (
          <Card>
            <Empty description="Elegí una categoría del árbol para ver y editar sus atributos" />
          </Card>
        ) : (
          <Card
            title={
              <Space>
                {categoria.nombre}
                <Tag>{NIVELES[categoria.nivel]}</Tag>
                {categoria.etimCodigo && <Tag color="geekblue">ETIM {categoria.etimCodigo}</Tag>}
              </Space>
            }
            extra={
              <Space>
                {categoria.nivel < 3 && (
                  <Button size="small" onClick={() => setEditCat({ id: null, padreId: categoria.id, nombre: '', etimCodigo: null })}>
                    Agregar {NIVELES[categoria.nivel + 1].toLowerCase()}
                  </Button>
                )}
                <Button size="small" onClick={() => setEditCat({ id: categoria.id, padreId: categoria.padreId, nombre: categoria.nombre, etimCodigo: categoria.etimCodigo })}>
                  Renombrar
                </Button>
                <Popconfirm
                  title="¿Borrar esta categoría?"
                  okText="Borrar"
                  cancelText="Cancelar"
                  onConfirm={() =>
                    api
                      .eliminarCategoria(categoria.id)
                      .then(() => {
                        setElegida(null);
                        message.success('Categoría borrada.');
                      })
                      .catch((e) => message.error(mensajeDeError(e)))
                  }
                >
                  <Button size="small" danger>
                    Borrar
                  </Button>
                </Popconfirm>
              </Space>
            }
          >
            <Space style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }}>
              <Typography.Text strong>Atributos de esta categoría</Typography.Text>
              <Button size="small" type="primary" onClick={() => setEditAtr('nuevo')}>
                Agregar atributo
              </Button>
            </Space>
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={propios ?? []}
              locale={{ emptyText: 'Sin atributos propios.' }}
              columns={[
                { title: 'Nombre', render: (_, a) => `${a.nombre}${a.unidad ? ` (${a.unidad})` : ''}` },
                { title: 'Tipo', width: 130, render: (_, a) => TIPOS[a.tipo] + (a.valores?.length ? `: ${a.valores.length}` : '') },
                { title: 'Uso', render: (_, a) => marcas(a) },
                {
                  title: '',
                  width: 140,
                  render: (_, a) => (
                    <Space>
                      <Button size="small" onClick={() => setEditAtr(a)}>
                        Editar
                      </Button>
                      <Popconfirm
                        title="¿Borrar el atributo?"
                        description="Los productos conservan el valor cargado, pero ya no se muestra."
                        okText="Borrar"
                        cancelText="Cancelar"
                        onConfirm={() => api.eliminarAtributo(a.id)}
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
            {heredados.length > 0 && (
              <>
                <Typography.Text strong style={{ display: 'block', margin: '16px 0 8px' }}>
                  Heredados de categorías superiores
                </Typography.Text>
                <Table
                  rowKey="id"
                  size="small"
                  pagination={false}
                  dataSource={heredados}
                  columns={[
                    { title: 'Nombre', render: (_, a) => `${a.nombre}${a.unidad ? ` (${a.unidad})` : ''}` },
                    { title: 'Viene de', render: (_, a) => categorias?.find((c) => c.id === a.categoriaId)?.nombre },
                    { title: 'Uso', render: (_, a) => marcas(a) },
                  ]}
                />
              </>
            )}
          </Card>
        )}
      </Col>
      {editCat && <ModalCategoria edicion={editCat} onCerrar={() => setEditCat(null)} />}
      {editAtr && elegida && <ModalAtributo categoriaId={elegida} atributo={editAtr === 'nuevo' ? null : editAtr} onCerrar={() => setEditAtr(null)} />}
    </Row>
  );
}
