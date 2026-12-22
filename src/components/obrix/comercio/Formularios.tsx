'use client';

import { useMemo, useState } from 'react';
import { Button, Col, Form, Input, InputNumber, Row, Select, Space, Tag, TreeSelect, Typography } from 'antd';
import type { Atributo, Atributos, Categoria, Id, Marca, Producto } from '@/lib/obrix/dominio/tipos';
import { UNIDADES } from '@/lib/obrix/dominio/unidades';
import { api, cruda, useReferencias } from './api';
import type { DatosProductoNuevo } from '@/lib/api/obrixLocalClient';
import { useConsulta } from '../useConsulta';

export const OPCIONES_UNIDAD = UNIDADES.map((u) => ({ value: u.codigo, label: `${u.simbolo === 'unidad' ? 'u' : u.simbolo} (${u.nombre})` }));

interface NodoArbol {
  value: Id;
  title: string;
  selectable?: boolean;
  children?: NodoArbol[];
}

/** Árbol para TreeSelect. Con soloHojas, solo se eligen categorías del último nivel. */
export function arbolCategorias(categorias: Categoria[], soloHojas: boolean): NodoArbol[] {
  const hijos = (padreId: Id | null): NodoArbol[] =>
    categorias
      .filter((c) => c.padreId === padreId)
      .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
      .map((c) => {
        const sub = hijos(c.id);
        return { value: c.id, title: c.nombre, selectable: !soloHojas || sub.length === 0, children: sub.length ? sub : undefined };
      });
  return hijos(null);
}

export function SelectorCategoria({ soloHojas = true, ...props }: { soloHojas?: boolean } & Record<string, unknown>) {
  const categorias = useReferencias()?.categorias;
  const arbol = useMemo(() => arbolCategorias(categorias ?? [], soloHojas), [categorias, soloHojas]);
  return (
    <TreeSelect
      showSearch
      treeNodeFilterProp="title"
      treeData={arbol}
      placeholder="Elegí la categoría"
      treeDefaultExpandAll={false}
      allowClear
      style={{ width: '100%' }}
      {...props}
    />
  );
}

/** Valor del selector de marca: id de una marca existente o "nueva:Nombre". */
export type ValorMarca = Id | `nueva:${string}` | undefined | null;

export function SelectorMarca(props: { value?: ValorMarca; onChange?: (v: ValorMarca) => void }) {
  const marcas = useReferencias()?.marcas;
  const [texto, setTexto] = useState('');
  const t = texto.trim();
  const existe = (marcas ?? []).some((m) => m.nombre.toLowerCase() === t.toLowerCase());
  const opciones = [
    ...(marcas ?? []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).map((m: Marca) => ({ value: m.id as ValorMarca, label: m.nombre })),
    ...(t && !existe ? [{ value: `nueva:${t}` as ValorMarca, label: `Crear marca nueva: ${t}` }] : []),
  ];
  if (typeof props.value === 'string' && !opciones.some((o) => o.value === props.value))
    opciones.push({ value: props.value, label: `Marca nueva: ${props.value.slice(6)}` });
  return (
    <Select
      showSearch
      allowClear
      placeholder="Sin marca"
      value={props.value ?? undefined}
      onChange={(v) => props.onChange?.(v ?? null)}
      onSearch={setTexto}
      filterOption={(input, op) => String(op?.label ?? '').toLowerCase().includes(input.toLowerCase())}
      options={opciones}
    />
  );
}

/** Tipos de la Consola activos, agrupados por la categoría donde caen. */
export function SelectorTipo(props: { value?: string | null; onChange?: (v: string | null) => void; categoriaId?: Id | null; style?: React.CSSProperties }) {
  const tipos = useReferencias()?.tipos;
  const grupos = useMemo(() => {
    const porRuta = new Map<string, Array<{ value: string; label: string }>>();
    for (const t of tipos ?? []) {
      if (!t.tipo.activo && t.tipo.id !== props.value) continue;
      const ruta = t.ruta ?? 'Sin categoría';
      if (!porRuta.has(ruta)) porRuta.set(ruta, []);
      porRuta.get(ruta)!.push({ value: t.tipo.id, label: t.tipo.nombre });
    }
    // Los tipos de la categoría elegida van primero
    const propia = props.categoriaId ? (tipos ?? []).find((t) => t.tipo.categoriaId === props.categoriaId)?.ruta : null;
    return [...porRuta.entries()]
      .sort(([a], [b]) => (a === propia ? -1 : b === propia ? 1 : a.localeCompare(b)))
      .map(([ruta, options]) => ({ label: ruta, options }));
  }, [tipos, props.categoriaId, props.value]);
  return (
    <Select
      showSearch
      allowClear
      placeholder="Sin tipo: no le llega a la Consola"
      value={props.value ?? undefined}
      onChange={(v) => props.onChange?.(v ?? null)}
      optionFilterProp="label"
      options={grupos}
      style={{ width: '100%', ...props.style }}
    />
  );
}

/** Nombre de cada tipo de la Consola, para mostrar en tablas. */
export function useNombresDeTipo(): Map<string, string> {
  const tipos = useReferencias()?.tipos;
  return useMemo(() => new Map((tipos ?? []).map((t) => [t.tipo.id, t.tipo.nombre])), [tipos]);
}

export function EtiquetaTipo({ tipoId, confianza }: { tipoId: string | null | undefined; confianza?: 'alta' | 'media' | 'baja' | null }) {
  const nombres = useNombresDeTipo();
  if (!tipoId) return <Tag>Sin tipo de la Consola</Tag>;
  const color = confianza === 'alta' || confianza === undefined || confianza === null ? 'cyan' : confianza === 'media' ? 'gold' : 'orange';
  return (
    <Tag color={color}>
      Consola: {nombres.get(tipoId) ?? tipoId}
      {confianza && confianza !== 'alta' ? ` (confianza ${confianza})` : ''}
    </Tag>
  );
}

/** Campo del tipo de la Consola, con un botón que lo propone a partir del nombre. */
function CampoTipo() {
  const form = Form.useFormInstance();
  const categoriaId = Form.useWatch('categoriaId');
  const [motivo, setMotivo] = useState<string | null>(null);
  const proponer = async () => {
    const nombre = form.getFieldValue('nombre');
    if (!nombre) return setMotivo('Escribí primero el nombre del producto.');
    const r = await api.sugerirTipo(nombre);
    if (r.tipoId) form.setFieldsValue({ tipoId: r.tipoId });
    setMotivo(r.motivo);
  };
  return (
    <Form.Item
      label="Tipo de la Consola"
      tooltip="Es lo que la Consola sabe buscar y calcular (cemento portland, látex interior...). Sin tipo, el producto no le llega a la Consola."
      extra={motivo}
    >
      <Space.Compact style={{ width: '100%' }}>
        <Form.Item name="tipoId" noStyle>
          <SelectorTipo categoriaId={categoriaId} />
        </Form.Item>
        <Button onClick={proponer}>Proponer</Button>
      </Space.Compact>
    </Form.Item>
  );
}

/** Campos de atributos según la categoría (incluye los heredados). */
export function CamposAtributos({ categoriaId }: { categoriaId: Id | null | undefined }) {
  const { datos: atributos } = useConsulta(
    () => (categoriaId ? cruda.obtenerAtributos(categoriaId) : Promise.resolve({ ok: true as const, data: [] as Atributo[] })),
    [categoriaId],
  );
  if (!categoriaId) return <Typography.Text type="secondary">Elegí una categoría para ver sus atributos.</Typography.Text>;
  if (!atributos?.length) return <Typography.Text type="secondary">Esta categoría no tiene atributos.</Typography.Text>;
  return (
    <Row gutter={12}>
      {atributos.map((a) => (
        <Col key={a.id} xs={24} sm={12}>
          <Form.Item
            name={['atributos', a.clave]}
            label={a.unidad ? `${a.nombre} (${a.unidad})` : a.nombre}
            extra={a.obligatorio ? 'Si queda vacío, el producto se guarda igual y se marca como incompleto.' : undefined}
            tooltip={a.claveComparacion ? 'Se usa para comparar productos equivalentes' : undefined}
          >
            {a.tipo === 'numero' ? (
              <InputNumber style={{ width: '100%' }} decimalSeparator="," min={0} />
            ) : a.tipo === 'lista' ? (
              <Select allowClear options={(a.valores ?? []).map((v) => ({ value: v, label: v }))} />
            ) : a.tipo === 'booleano' ? (
              <Select
                allowClear
                options={[
                  { value: true, label: 'Sí' },
                  { value: false, label: 'No' },
                ]}
              />
            ) : (
              <Input />
            )}
          </Form.Item>
        </Col>
      ))}
    </Row>
  );
}

export function CampoContenido({ prefijo = '' }: { prefijo?: string }) {
  return (
    <Form.Item label="Contenido del envase" required tooltip="Lo que trae lo que se vende: 20 L, 50 kg, 100 unidades...">
      <Space.Compact style={{ width: '100%' }}>
        <Form.Item name={`${prefijo}cantidad`} noStyle rules={[{ required: true, message: 'Falta la cantidad.' }]}>
          <InputNumber style={{ width: '45%' }} min={0.0001} decimalSeparator="," placeholder="Cantidad" />
        </Form.Item>
        <Form.Item name={`${prefijo}unidadCodigo`} noStyle rules={[{ required: true, message: 'Falta la unidad.' }]}>
          <Select style={{ width: '55%' }} options={OPCIONES_UNIDAD} placeholder="Unidad" />
        </Form.Item>
      </Space.Compact>
    </Form.Item>
  );
}

/** Campos del producto del catálogo. Usa los nombres de ValoresProducto. */
export function CamposProducto() {
  const categoriaId = Form.useWatch('categoriaId');
  return (
    <>
      <Form.Item name="nombre" label="Nombre del producto" rules={[{ required: true, message: 'Falta el nombre.' }]}>
        <Input placeholder="Ej.: Látex interior mate blanco 20 L" />
      </Form.Item>
      <Row gutter={12}>
        <Col xs={24} sm={12}>
          <Form.Item name="marca" label="Marca">
            <SelectorMarca />
          </Form.Item>
        </Col>
        <Col xs={24} sm={12}>
          <Form.Item name="categoriaId" label="Categoría" rules={[{ required: true, message: 'Falta la categoría.' }]}>
            <SelectorCategoria />
          </Form.Item>
        </Col>
      </Row>
      <CampoTipo />
      <Row gutter={12}>
        <Col xs={24} sm={12}>
          <CampoContenido />
        </Col>
        <Col xs={24} sm={6}>
          <Form.Item name="gtin" label="Código de barras">
            <Input placeholder="EAN de 8 a 14 dígitos" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={6}>
          <Form.Item name="modelo" label="Modelo">
            <Input />
          </Form.Item>
        </Col>
      </Row>
      <Typography.Title level={5} style={{ marginTop: 4 }}>
        Atributos
      </Typography.Title>
      <CamposAtributos categoriaId={categoriaId} />
    </>
  );
}

export interface ValoresProducto {
  nombre: string;
  marca: ValorMarca;
  categoriaId: Id;
  cantidad: number;
  unidadCodigo: string;
  gtin?: string;
  modelo?: string;
  atributos?: Atributos;
  tipoId?: string | null;
}

export function valoresAProducto(v: ValoresProducto): DatosProductoNuevo {
  const marcaNueva = typeof v.marca === 'string' ? v.marca.slice(6) : null;
  return {
    nombre: v.nombre,
    marcaId: typeof v.marca === 'number' ? v.marca : null,
    marcaNueva,
    categoriaId: v.categoriaId,
    modelo: v.modelo ?? null,
    gtin: v.gtin?.replace(/\s/g, '') || null,
    atributos: v.atributos ?? {},
    contenido: v.cantidad,
    unidadCodigo: v.unidadCodigo,
    tipoId: v.tipoId ?? null,
  };
}

export function productoAValores(p: Producto): ValoresProducto {
  return {
    nombre: p.nombre,
    marca: p.marcaId,
    categoriaId: p.categoriaId,
    cantidad: p.contenido,
    unidadCodigo: p.unidadCodigo,
    gtin: p.gtin ?? undefined,
    modelo: p.modelo ?? undefined,
    atributos: p.atributos,
    tipoId: p.tipoId,
  };
}
