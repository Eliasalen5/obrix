'use client';

import { useEffect, useState } from 'react';
import { Alert, App, Button, Col, Descriptions, Form, Modal, Progress, Radio, Row, Select, Space, Statistic, Table, Tabs, Tag, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import type { SugerenciaDetallada } from '@/lib/api/obrixAdminClient';
import { api, cruda, lectura, useConsulta } from './api';
import { EtiquetaConfianza, EtiquetaOrigen, fechaHora, mensajeDeError } from '../comunes';
import { CamposProducto, EtiquetaTipo, productoAValores, SelectorTipo, valoresAProducto, type ValoresProducto } from './Formularios';
import { formatoContenido, formatoPesos } from '@/lib/obrix/dominio/unidades';
import type { Id } from '@/lib/obrix/dominio/tipos';
import { seBloquea, type ClaseRazon, type Razon } from '@/lib/obrix/dominio/razones';

const UMBRAL_METRICA = 70;

const CLASE_RAZON: Record<ClaseRazon, { color: string; texto: string }> = {
  bloquea: { color: 'red', texto: 'No se puede aceptar así' },
  falta: { color: 'gold', texto: 'Falta' },
  duda: { color: 'orange', texto: 'Para mirar' },
  por_que: { color: 'blue', texto: 'Por qué' },
};
const ORDEN_RAZON: ClaseRazon[] = ['bloquea', 'falta', 'duda', 'por_que'];

/** La lista de razones, de la más grave a la explicación general. */
export function RazonesRevision({ razones }: { razones: Razon[] }) {
  const ordenadas = [...razones].sort((a, b) => ORDEN_RAZON.indexOf(a.clase) - ORDEN_RAZON.indexOf(b.clase));
  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      {ordenadas.map((r, i) => (
        <div key={i} className="razon-revision">
          <Tag color={CLASE_RAZON[r.clase].color}>{CLASE_RAZON[r.clase].texto}</Tag> {r.texto}
        </div>
      ))}
    </Space>
  );
}

type FiltroRazon = 'todas' | 'bloquea' | 'falta' | 'duda' | 'limpias';
const coincide = (s: SugerenciaDetallada, f: FiltroRazon) =>
  f === 'todas' ? true : f === 'limpias' ? s.razones.every((r) => r.clase === 'por_que') : s.razones.some((r) => r.clase === f);

function TextoDelLocal({ s }: { s: SugerenciaDetallada }) {
  const o = s.oferta;
  return (
    <>
      <div>
        <b>{o.nombreOriginal}</b>
      </div>
      <div className="obx-sec">
        {s.local} · {o.codigoLocal}
        {o.marcaTexto ? ` · marca: ${o.marcaTexto}` : ''}
        {o.gtin ? ` · EAN ${o.gtin}` : ''}
      </div>
      <div className="obx-sec">
        {formatoPesos(o.precio)} · {formatoContenido(o.cantidad, o.unidadCodigo)}
      </div>
    </>
  );
}

function Propuesta({ s }: { s: SugerenciaDetallada }) {
  const sg = s.sugerencia;
  if (sg.tipo === 'emparejamiento' && s.productoPropuesto)
    return (
      <>
        <Tag color="blue">Es un producto del catálogo</Tag>
        <div>
          <Link href={`/producto/${s.productoPropuesto.id}`}>{s.productoPropuesto.nombre}</Link>
        </div>
        <div className="obx-sec">
          {s.marcaPropuesta ?? 'Sin marca'} · {formatoContenido(s.productoPropuesto.contenido, s.productoPropuesto.unidadCodigo)} · {s.rutaPropuesta}
        </div>
        <EtiquetaTipo tipoId={s.productoPropuesto.tipoId ?? sg.propuesta.tipoId} confianza={s.productoPropuesto.tipoId ? null : sg.propuesta.tipoConfianza} />
      </>
    );
  return (
    <>
      <Tag color="purple">Producto nuevo</Tag>
      <div>{sg.propuesta.nombre ?? s.oferta.nombreOriginal}</div>
      <div className="obx-sec">
        {s.marcaPropuesta ?? s.oferta.marcaTexto ?? 'Sin marca'} · {formatoContenido(sg.propuesta.cantidad, sg.propuesta.unidadCodigo)} ·{' '}
        {s.rutaPropuesta ?? <Typography.Text type="danger">sin categoría</Typography.Text>}
      </div>
      <EtiquetaTipo tipoId={sg.propuesta.tipoId} confianza={sg.propuesta.tipoConfianza} />
      {s.candidatos.length > 0 && (
        <div className="obx-sec">
          Parecidos: {s.candidatos.map((c) => `${c.producto.nombre} (${Math.round(c.similitud * 100)} %)`).join(' · ')}
        </div>
      )}
    </>
  );
}

function BuscadorProducto({ value, onChange, excluir }: { value?: Id; onChange?: (v: Id) => void; excluir?: Id | null }) {
  const [texto, setTexto] = useState('');
  const { datos } = useConsulta(() => cruda.listarProductos({ texto }), [texto]);
  return (
    <Select
      showSearch
      value={value}
      onChange={onChange}
      onSearch={setTexto}
      filterOption={false}
      placeholder="Buscá en el catálogo por nombre, marca o código de barras"
      style={{ width: '100%' }}
      options={(datos ?? [])
        .filter((p) => p.producto.id !== excluir)
        .slice(0, 30)
        .map((p) => ({
          value: p.producto.id,
          label: `${p.producto.nombre} · ${p.marca ?? 'sin marca'} · ${formatoContenido(p.producto.contenido, p.producto.unidadCodigo)}${p.producto.estado === 'provisorio' ? ' (sin revisar)' : ''}`,
        }))}
    />
  );
}

function ModalCorregir({ s, onCerrar }: { s: SugerenciaDetallada; onCerrar: () => void }) {
  const { message } = App.useApp();
  const sg = s.sugerencia;
  const provisorioId = sg.tipo === 'producto_nuevo' ? sg.propuesta.productoId : null;
  const [modo, setModo] = useState<'existente' | 'nuevo'>(sg.tipo === 'emparejamiento' ? 'existente' : 'nuevo');
  const [elegido, setElegido] = useState<Id | undefined>(sg.tipo === 'emparejamiento' ? (sg.propuesta.productoId ?? undefined) : s.candidatos[0]?.producto.id);
  const [form] = Form.useForm<ValoresProducto>();
  const [guardando, setGuardando] = useState(false);
  const { datos: elegidoProducto } = useConsulta(() => lectura.obtenerFicha(elegido ?? -1), [elegido]);
  const [tipoParaElegido, setTipoParaElegido] = useState<string | null>(sg.propuesta.tipoId);

  useEffect(() => {
    const p = sg.propuesta;
    if (provisorioId && s.productoPropuesto) form.setFieldsValue(productoAValores(s.productoPropuesto));
    else
      form.setFieldsValue({
        nombre: p.nombre ?? s.oferta.nombreOriginal,
        marca: p.marcaId ?? (s.oferta.marcaTexto ? (`nueva:${s.oferta.marcaTexto}` as const) : null),
        categoriaId: p.categoriaId ?? undefined,
        cantidad: p.cantidad,
        unidadCodigo: p.unidadCodigo,
        gtin: s.oferta.gtin ?? undefined,
        atributos: p.atributos,
        tipoId: p.tipoId,
      });
  }, [form, s, sg, provisorioId]);

  const guardar = async () => {
    setGuardando(true);
    try {
      if (modo === 'existente') {
        if (!elegido) throw new Error('Elegí el producto del catálogo.');
        const sinTipo = elegidoProducto && !elegidoProducto.producto.tipoId;
        await api.resolverSugerencia(sg.id, { tipo: 'emparejar', productoId: elegido, ...(sinTipo ? { tipoId: tipoParaElegido } : {}) });
      } else {
        const v = await form.validateFields();
        await api.resolverSugerencia(sg.id, { tipo: 'nuevo', producto: valoresAProducto(v) });
      }
      message.success('Revisado.');
      onCerrar();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return; // el formulario ya muestra qué falta
      message.error(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal open title="Corregir propuesta" width={820} onCancel={onCerrar} onOk={guardar} okText="Guardar decisión" cancelText="Cancelar" confirmLoading={guardando} destroyOnClose>
      <Descriptions size="small" column={1} bordered style={{ marginBottom: 16 }}>
        <Descriptions.Item label="Lo que cargó el local">
          <TextoDelLocal s={s} />
        </Descriptions.Item>
        <Descriptions.Item label="Por qué está en revisión">
          <RazonesRevision razones={s.razones} />
        </Descriptions.Item>
      </Descriptions>
      <Radio.Group value={modo} onChange={(e) => setModo(e.target.value)} style={{ marginBottom: 16 }}>
        <Radio.Button value="existente">Es un producto que ya está en el catálogo</Radio.Button>
        <Radio.Button value="nuevo">Es un producto nuevo</Radio.Button>
      </Radio.Group>
      {modo === 'existente' ? (
        <>
          {s.candidatos.length > 0 && (
            <>
              <Typography.Text strong>Candidatos</Typography.Text>
              <Radio.Group value={elegido} onChange={(e) => setElegido(e.target.value)} style={{ display: 'block', margin: '8px 0 16px' }}>
                <Space direction="vertical">
                  {s.candidatos
                    .filter((c) => c.producto.id !== provisorioId)
                    .map((c) => (
                      <Radio key={c.producto.id} value={c.producto.id}>
                        {c.producto.nombre} · {c.marca ?? 'sin marca'} · {formatoContenido(c.producto.contenido, c.producto.unidadCodigo)}{' '}
                        <EtiquetaConfianza valor={c.similitud} />
                      </Radio>
                    ))}
                </Space>
              </Radio.Group>
            </>
          )}
          <Typography.Text strong>Otro producto</Typography.Text>
          <div style={{ marginTop: 8 }}>
            <BuscadorProducto value={elegido} onChange={setElegido} excluir={provisorioId} />
          </div>
          {elegidoProducto && !elegidoProducto.producto.tipoId && (
            <div style={{ marginTop: 16 }}>
              <Typography.Text strong>Tipo de la Consola para ese producto</Typography.Text>
              <div className="obx-sec" style={{ marginBottom: 8 }}>
                El producto todavía no tiene tipo, así que no le llega a la Consola. Si lo elegís acá, queda guardado en el producto.
              </div>
              <SelectorTipo value={tipoParaElegido} onChange={setTipoParaElegido} categoriaId={elegidoProducto.producto.categoriaId} />
            </div>
          )}
          {provisorioId && (
            <Alert
              style={{ marginTop: 12 }}
              type="info"
              showIcon
              message="El producto provisorio que creó el local se borra y sus publicaciones pasan al producto que elijas."
            />
          )}
        </>
      ) : (
        <Form form={form} layout="vertical">
          <CamposProducto />
        </Form>
      )}
    </Modal>
  );
}

function Pendientes() {
  const { message, modal } = App.useApp();
  const { datos, cargando } = useConsulta(() => cruda.obtenerSugerencias('pendiente'), []);
  const [seleccion, setSeleccion] = useState<Id[]>([]);
  const [corrigiendo, setCorrigiendo] = useState<SugerenciaDetallada | null>(null);
  const [filtro, setFiltro] = useState<FiltroRazon>('todas');
  const todas = datos ?? [];
  const cuenta = (f: FiltroRazon) => todas.filter((s) => coincide(s, f)).length;
  const visibles = todas.filter((s) => coincide(s, filtro));

  const aceptar = async (ids: Id[]) => {
    try {
      const r = await api.aceptarEnLote(ids);
      setSeleccion([]);
      if (r.salteadas.length)
        modal.warning({
          title: `Se aceptaron ${r.aceptadas}. ${r.salteadas.length} necesitan corrección`,
          content: r.salteadas.map((x) => <div key={x.id}>{x.motivo}</div>),
        });
      else message.success(r.aceptadas === 1 ? 'Propuesta aceptada.' : `Se aceptaron ${r.aceptadas} propuestas.`);
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };

  return (
    <>
      <Space style={{ marginBottom: 12 }}>
        <Button type="primary" disabled={!seleccion.length} onClick={() => aceptar(seleccion)}>
          Aceptar seleccionadas ({seleccion.length})
        </Button>
        <span className="obx-sec">Ordenadas de mayor a menor confianza. Revisá con cuidado las de confianza baja.</span>
      </Space>
      <div style={{ marginBottom: 12 }}>
        <Radio.Group value={filtro} onChange={(e) => setFiltro(e.target.value)} optionType="button" size="small">
          <Radio.Button value="todas">Todas ({todas.length})</Radio.Button>
          <Radio.Button value="bloquea">No se pueden aceptar así ({cuenta('bloquea')})</Radio.Button>
          <Radio.Button value="falta">Les falta algo ({cuenta('falta')})</Radio.Button>
          <Radio.Button value="duda">Para mirar ({cuenta('duda')})</Radio.Button>
          <Radio.Button value="limpias">Sin observaciones ({cuenta('limpias')})</Radio.Button>
        </Radio.Group>
      </div>
      <Table
        rowKey={(s) => s.sugerencia.id}
        loading={cargando && !datos}
        dataSource={visibles}
        locale={{ emptyText: filtro === 'todas' ? 'No hay nada para revisar.' : 'Ninguna con este filtro.' }}
        rowSelection={{ selectedRowKeys: seleccion, onChange: (k) => setSeleccion(k as Id[]), getCheckboxProps: (s) => ({ disabled: seBloquea(s.razones) }) }}
        pagination={{ pageSize: 20, showSizeChanger: false }}
        columns={[
          { title: 'Lo que cargó el local', render: (_, s) => <TextoDelLocal s={s} /> },
          { title: 'Propuesta', render: (_, s) => <Propuesta s={s} /> },
          {
            title: 'Por qué está en revisión',
            width: '34%',
            render: (_, s) => <RazonesRevision razones={s.razones} />,
          },
          {
            title: 'Confianza',
            width: 130,
            render: (_, s) => (
              <Space direction="vertical" size={2}>
                <EtiquetaConfianza valor={s.sugerencia.confianza} />
                <EtiquetaOrigen origen={s.sugerencia.origen} />
              </Space>
            ),
          },
          {
            title: '',
            width: 230,
            render: (_, s) => (
              <Space wrap>
                <Tooltip title={seBloquea(s.razones) ? 'Así como está no se puede aceptar: usá Corregir.' : undefined}>
                  <Button type="primary" size="small" disabled={seBloquea(s.razones)} onClick={() => aceptar([s.sugerencia.id])}>
                    Aceptar
                  </Button>
                </Tooltip>
                <Button size="small" onClick={() => setCorrigiendo(s)}>
                  Corregir
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={() =>
                    modal.confirm({
                      title: '¿Rechazar esta propuesta?',
                      content: 'La publicación del local queda sin emparejar. Podés volver a clasificarla desde una nueva importación.',
                      okText: 'Rechazar',
                      cancelText: 'Cancelar',
                      onOk: () => api.rechazarSugerencia(s.sugerencia.id).catch((e) => message.error(mensajeDeError(e))),
                    })
                  }
                >
                  Rechazar
                </Button>
              </Space>
            ),
          },
        ]}
      />
      {corrigiendo && <ModalCorregir s={corrigiendo} onCerrar={() => setCorrigiendo(null)} />}
    </>
  );
}

const ESTADOS: Record<string, { color: string; texto: string }> = {
  aceptada: { color: 'green', texto: 'Aceptada sin cambios' },
  editada: { color: 'gold', texto: 'Corregida' },
  rechazada: { color: 'red', texto: 'Rechazada' },
};

function Revisadas() {
  const { datos, cargando } = useConsulta(() => cruda.obtenerSugerencias('revisadas'), []);
  return (
    <Table
      rowKey={(s) => s.sugerencia.id}
      loading={cargando && !datos}
      dataSource={datos ?? []}
      locale={{ emptyText: 'Todavía no revisaste nada.' }}
      pagination={{ pageSize: 20, showSizeChanger: false }}
      columns={[
        { title: 'Lo que cargó el local', render: (_, s) => <TextoDelLocal s={s} /> },
        {
          title: 'Quedó como',
          render: (_, s) =>
            s.oferta.productoId ? <Link href={`/producto/${s.oferta.productoId}`}>Ver producto</Link> : <span className="obx-sec">Sin emparejar</span>,
        },
        { title: 'Propuesto por', width: 150, render: (_, s) => <EtiquetaOrigen origen={s.sugerencia.origen} /> },
        { title: 'Decisión', width: 170, render: (_, s) => <Tag color={ESTADOS[s.sugerencia.estado]?.color}>{ESTADOS[s.sugerencia.estado]?.texto}</Tag> },
        { title: 'Revisó', width: 200, render: (_, s) => `${s.sugerencia.revisadoPor ?? ''} · ${fechaHora(s.sugerencia.revisadoAt)}` },
      ]}
    />
  );
}

export default function ColaRevision() {
  const { datos: metrica } = useConsulta(() => cruda.metricaRevision(), []);
  const { datos: pendientes } = useConsulta(() => cruda.obtenerSugerencias('pendiente'), []);
  return (
    <div className="obx-panel">
      <Row gutter={24} align="middle" style={{ marginBottom: 16 }}>
        <Col flex="auto">
          <Typography.Title level={4} style={{ margin: 0 }}>
            Cola de revisión
          </Typography.Title>
          <Typography.Text type="secondary">
            Cada línea nueva que carga un local pasa una vez por acá: Obrix propone con qué producto del catálogo corresponde, o cómo clasificarla si es un
            producto nuevo. Cuando la aceptás, los precios que el local vuelva a subir con ese mismo código entran solos. Las listas de los locales de prueba de
            la Consola entraron sin pasar por acá cuando el normalizador las reconoció con seguridad; quedó lo que tiene alguna duda. Cada fila dice por qué
            está en revisión. Nada cambia hasta que la aceptás o la corregís.
          </Typography.Text>
        </Col>
        <Col>
          <Statistic title="Pendientes" value={pendientes?.length ?? 0} />
        </Col>
        <Col style={{ width: 260 }}>
          <Tooltip title={`Si las propuestas se aceptan sin cambios al menos el ${UMBRAL_METRICA} % de las veces, vale la pena sumar más automatización.`}>
            <div className="obx-sec">Aceptadas sin cambios</div>
            {metrica?.porcentaje === null || metrica === undefined ? (
              <div className="obx-sec">Sin datos todavía</div>
            ) : (
              <>
                <Progress percent={metrica.porcentaje} status={metrica.porcentaje >= UMBRAL_METRICA ? 'success' : 'normal'} />
                <div className="obx-sec">
                  {metrica.sinCambios} de {metrica.revisadas} revisadas
                </div>
              </>
            )}
          </Tooltip>
        </Col>
      </Row>
      <Tabs
        items={[
          { key: 'pendientes', label: 'Pendientes', children: <Pendientes /> },
          { key: 'revisadas', label: 'Revisadas', children: <Revisadas /> },
        ]}
      />
    </div>
  );
}
