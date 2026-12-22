'use client';

import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Col, Form, Input, InputNumber, List, Result, Row, Select, Space, Tag, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { api } from './api';
import type { ProductoParecido } from '@/lib/api/obrixLocalClient';
import { EtiquetaProducto, mensajeDeError } from '../comunes';
import { CampoContenido, CamposProducto, valoresAProducto, type ValoresProducto } from './Formularios';
import { formatoContenido } from '@/lib/obrix/dominio/unidades';
import type { Producto } from '@/lib/obrix/dominio/tipos';

type Paso = { tipo: 'buscar' } | { tipo: 'existente'; producto: Producto; marca: string | null } | { tipo: 'nuevo' } | { tipo: 'listo'; nuevo: boolean; nombre: string };

export const OPCIONES_STOCK = [
  { value: 'si', label: 'Sí, hay' },
  { value: 'no', label: 'No hay' },
  { value: 'nc', label: 'Sin confirmar' },
];

/** Selector de stock: true, false o null (sin confirmar). */
export function SelectorStock({ value, onChange }: { value?: boolean | null; onChange?: (v: boolean | null) => void }) {
  return (
    <Select
      value={value === true ? 'si' : value === false ? 'no' : 'nc'}
      onChange={(v) => onChange?.(v === 'si' ? true : v === 'no' ? false : null)}
      options={OPCIONES_STOCK}
    />
  );
}

function CamposOferta() {
  return (
    <Row gutter={12}>
      <Col xs={24} sm={8}>
        <Form.Item name="codigoLocal" label="Tu código" rules={[{ required: true, message: 'Falta el código.' }]} tooltip="El código con el que lo identificás en tu local">
          <Input placeholder="Ej.: FER-01234" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={16}>
        <Form.Item name="nombreOriginal" label="Nombre como lo vendés" rules={[{ required: true, message: 'Falta el nombre.' }]}>
          <Input />
        </Form.Item>
      </Col>
      <Col xs={24} sm={8}>
        <Form.Item name="precio" label="Precio (con IVA)" rules={[{ required: true, message: 'Falta el precio.' }]}>
          <InputNumber style={{ width: '100%' }} min={0.01} prefix="$" decimalSeparator="," />
        </Form.Item>
      </Col>
      <Col xs={24} sm={8}>
        <Form.Item name="presentacion" label="Presentación" tooltip="Opcional: balde, bolsa, caja, rollo...">
          <Input placeholder="Ej.: Balde" />
        </Form.Item>
      </Col>
      <Col xs={24} sm={8}>
        <Form.Item name="stock" label="¿Hay stock?" tooltip="Si no lo decís, la Consola lo muestra como stock sin confirmar.">
          <SelectorStock />
        </Form.Item>
      </Col>
    </Row>
  );
}

export default function CargarProducto() {
  const { message } = App.useApp();
  const router = useRouter();
  const navegar = (destino: string) => router.push(destino);
  const [paso, setPaso] = useState<Paso>({ tipo: 'buscar' });
  const [texto, setTexto] = useState('');
  const [parecidos, setParecidos] = useState<ProductoParecido[] | null>(null);
  const [formOferta] = Form.useForm();
  const [formNuevo] = Form.useForm();
  const [guardando, setGuardando] = useState(false);
  // Los formularios solo existen en su paso: los valores se cargan cuando ya están montados,
  // porque tocar un form de antd antes de que se monte da el aviso "not connected to any Form element".
  const [valoresOferta, setValoresOferta] = useState<Record<string, unknown> | null>(null);
  const [valoresNuevo, setValoresNuevo] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (paso.tipo === 'existente' && valoresOferta) {
      formOferta.setFieldsValue(valoresOferta);
      setValoresOferta(null);
    }
    if (paso.tipo === 'nuevo' && valoresNuevo) {
      formNuevo.resetFields();
      formNuevo.setFieldsValue(valoresNuevo);
      setValoresNuevo(null);
    }
  }, [paso.tipo, valoresOferta, valoresNuevo, formOferta, formNuevo]);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 3) {
      setParecidos(null);
      return;
    }
    const espera = setTimeout(() => api.buscarParecidos(t).then(setParecidos, () => setParecidos(null)), 250);
    return () => clearTimeout(espera);
  }, [texto]);

  const elegir = (p: ProductoParecido) => {
    setValoresOferta({
      codigoLocal: '',
      nombreOriginal: /^\d{8,14}$/.test(texto.trim()) ? p.producto.nombre : texto.trim(),
      precio: null,
      presentacion: '',
      cantidad: p.producto.contenido,
      unidadCodigo: p.producto.unidadCodigo,
      stock: null,
    });
    setPaso({ tipo: 'existente', producto: p.producto, marca: p.marca });
  };

  const empezarNuevo = async () => {
    const t = texto.trim();
    const esCodigo = /^\d{8,14}$/.test(t);
    const s = esCodigo ? null : await api.sugerirClasificacion(t);
    setValoresNuevo({
      nombreOriginal: esCodigo ? '' : t,
      gtin: esCodigo ? t : undefined,
      nombre: s?.nombre ?? '',
      marca: s?.marcaId ?? null,
      categoriaId: s?.categoriaId ?? undefined,
      cantidad: s?.cantidad ?? 1,
      unidadCodigo: s?.unidadCodigo ?? 'C62',
      atributos: s?.atributos ?? {},
      tipoId: s?.tipoId ?? null,
      stock: null,
    });
    setPaso({ tipo: 'nuevo' });
  };

  const guardarExistente = async (v: { codigoLocal: string; nombreOriginal: string; precio: number; presentacion?: string; cantidad: number; unidadCodigo: string; stock?: boolean | null }) => {
    if (paso.tipo !== 'existente') return;
    setGuardando(true);
    try {
      await api.crearOferta(paso.producto.id, { ...v, presentacion: v.presentacion || null, stock: v.stock ?? null });
      setPaso({ tipo: 'listo', nuevo: false, nombre: paso.producto.nombre });
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  const guardarNuevo = async (v: ValoresProducto & { codigoLocal: string; nombreOriginal: string; precio: number; presentacion?: string; stock?: boolean | null }) => {
    setGuardando(true);
    try {
      const { producto } = await api.crearProductoYOferta(valoresAProducto(v), {
        codigoLocal: v.codigoLocal,
        nombreOriginal: v.nombreOriginal,
        precio: v.precio,
        presentacion: v.presentacion || null,
        cantidad: v.cantidad,
        unidadCodigo: v.unidadCodigo,
        stock: v.stock ?? null,
      });
      setPaso({ tipo: 'listo', nuevo: true, nombre: producto.nombre });
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  const reiniciar = () => {
    setTexto('');
    setParecidos(null);
    setPaso({ tipo: 'buscar' });
  };

  if (paso.tipo === 'listo')
    return (
      <div className="obx-panel">
        <Result
          status="success"
          title={paso.nuevo ? 'Producto cargado y enviado a revisión' : 'Producto agregado a tu lista'}
          subTitle={
            paso.nuevo
              ? `"${paso.nombre}" ya aparece en la búsqueda con la marca «sin revisar» hasta que lo revise el administrador.`
              : `"${paso.nombre}" ya aparece en la búsqueda con tu precio.`
          }
          extra={[
            <Button key="otro" type="primary" onClick={reiniciar}>
              Cargar otro
            </Button>,
            <Button key="lista" onClick={() => navegar('/comercio/ofertas')}>
              Ver mis productos
            </Button>,
          ]}
        />
      </div>
    );

  return (
    <Row gutter={16}>
      <Col xs={24} lg={paso.tipo === 'buscar' ? 16 : 10}>
        <Card title="1. ¿Qué producto querés cargar?">
          <Input.Search
            size="large"
            placeholder="Escribí el nombre o el código de barras. Ej.: tarugo 8 mm, látex 20 L, 7790..."
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              if (paso.tipo !== 'buscar') setPaso({ tipo: 'buscar' });
            }}
            disabled={paso.tipo !== 'buscar'}
          />
          {paso.tipo !== 'buscar' && (
            <Button type="link" style={{ paddingLeft: 0 }} onClick={() => setPaso({ tipo: 'buscar' })}>
              Cambiar búsqueda
            </Button>
          )}
          {paso.tipo === 'buscar' && parecidos && (
            <>
              <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>
                {parecidos.length
                  ? 'Antes de crear uno nuevo, fijate si ya está en el catálogo. Así tu precio se compara con el de otros locales.'
                  : 'No encontramos nada parecido en el catálogo.'}
              </Typography.Paragraph>
              <List
                dataSource={parecidos}
                bordered
                renderItem={(p) => (
                  <List.Item
                    actions={[
                      p.yaLoVende ? (
                        <Tag key="ya">Ya lo vendés</Tag>
                      ) : (
                        <Button key="es" type="primary" onClick={() => elegir(p)}>
                          Es este
                        </Button>
                      ),
                    ]}
                  >
                    <List.Item.Meta
                      title={
                        <Space>
                          {p.producto.nombre}
                          <EtiquetaProducto estado={p.producto.estado} />
                        </Space>
                      }
                      description={`${p.marca ?? 'Sin marca'} · ${formatoContenido(p.producto.contenido, p.producto.unidadCodigo)} · ${p.ruta} · ${p.motivo}`}
                    />
                  </List.Item>
                )}
              />
              <Button style={{ marginTop: 12 }} onClick={empezarNuevo}>
                No está en la lista: cargar producto nuevo
              </Button>
            </>
          )}
          {paso.tipo === 'existente' && (
            <Alert
              style={{ marginTop: 12 }}
              type="info"
              showIcon
              message={paso.producto.nombre}
              description={`${paso.marca ?? 'Sin marca'} · ${formatoContenido(paso.producto.contenido, paso.producto.unidadCodigo)}`}
            />
          )}
        </Card>
      </Col>

      {paso.tipo === 'existente' && (
        <Col xs={24} lg={14}>
          <Card title="2. Tu precio para este producto">
            <Form form={formOferta} layout="vertical" onFinish={guardarExistente}>
              <CamposOferta />
              <Row gutter={12}>
                <Col xs={24} sm={12}>
                  <CampoContenido />
                </Col>
              </Row>
              <Space>
                <Button type="primary" htmlType="submit" loading={guardando}>
                  Guardar
                </Button>
                <Button onClick={() => setPaso({ tipo: 'buscar' })}>Cancelar</Button>
              </Space>
            </Form>
          </Card>
        </Col>
      )}

      {paso.tipo === 'nuevo' && (
        <Col xs={24} lg={14}>
          <Card title="2. Producto nuevo">
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="Completamos lo que pudimos leer del nombre. Revisá la categoría y los atributos."
              description="El producto se publica con la marca «sin revisar» y pasa a la cola de revisión del administrador."
            />
            <Form form={formNuevo} layout="vertical" onFinish={guardarNuevo}>
              <Typography.Title level={5}>Tu publicación</Typography.Title>
              <CamposOferta />
              <Typography.Title level={5}>Ficha del producto</Typography.Title>
              <CamposProducto />
              <Space>
                <Button type="primary" htmlType="submit" loading={guardando}>
                  Guardar y enviar a revisión
                </Button>
                <Button onClick={() => setPaso({ tipo: 'buscar' })}>Cancelar</Button>
              </Space>
            </Form>
          </Card>
        </Col>
      )}
    </Row>
  );
}
