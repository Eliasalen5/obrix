'use client';

import { useMemo, useState } from 'react';
import { App, Button, Col, InputNumber, Popconfirm, Popover, Row, Select, Space, Statistic, Table, Tabs, Tag, Typography } from 'antd';
import Link from 'next/link';
import { api, cruda, lectura, useConsulta } from './api';
import { mensajeDeError } from '../comunes';
import { TEXTO_MOTIVO, type MotivoExclusion, type OfertaConAviso } from '@/lib/obrix/dominio/consola';
import { TEXTO_AVISO, type TipoAviso } from '@/lib/obrix/dominio/controles';
import type { Id, Producto } from '@/lib/obrix/dominio/tipos';
import { EditorProducto } from './Catalogo';

const COLOR_MOTIVO: Record<MotivoExclusion, string> = {
  local_inactivo: 'red',
  fuera_de_lista: 'default',
  sin_revisar: 'blue',
  producto_sin_aprobar: 'orange',
  sin_tipo: 'gold',
  tipo_inactivo: 'default',
  unidad_incompatible: 'red',
};

const COLOR_AVISO: Record<TipoAviso, string> = {
  incompleto: 'gold',
  precio_fuera_de_rango: 'red',
  tamanio_raro: 'orange',
  contradice_nombre: 'purple',
};

const DONDE_SE_ARREGLA: Record<MotivoExclusion, { texto: string; ruta: string }> = {
  local_inactivo: { texto: 'Locales', ruta: '/dashboard/locales' },
  fuera_de_lista: { texto: 'Mis productos del local', ruta: '/comercio/ofertas' },
  sin_revisar: { texto: 'Cola de revisión', ruta: '/dashboard/revision' },
  producto_sin_aprobar: { texto: 'Cola de revisión', ruta: '/dashboard/revision' },
  sin_tipo: { texto: 'Catálogo', ruta: '/dashboard/catalogo' },
  tipo_inactivo: { texto: 'Tipos de la Consola', ruta: '/dashboard/tipos' },
  unidad_incompatible: { texto: 'Catálogo', ruta: '/dashboard/catalogo' },
};

/** Corrige el precio de la oferta ahí mismo. */
function CorregirPrecio({ ofertaId }: { ofertaId: Id }) {
  const { message } = App.useApp();
  const [abierto, setAbierto] = useState(false);
  const [precio, setPrecio] = useState<number | null>(null);
  const guardar = async () => {
    if (!precio || precio <= 0) return message.error('Ingresá un precio mayor a cero.');
    try {
      await api.actualizarOferta(ofertaId, { precio });
      message.success('Precio corregido.');
      setAbierto(false);
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };
  return (
    <Popover
      trigger="click"
      open={abierto}
      onOpenChange={setAbierto}
      title="Precio correcto (con IVA)"
      content={
        <Space>
          <InputNumber prefix="$" min={0} decimalSeparator="," value={precio} onChange={(v) => setPrecio(v)} style={{ width: 160 }} />
          <Button type="primary" onClick={guardar}>
            Guardar
          </Button>
        </Space>
      }
    >
      <Button size="small">Corregir precio</Button>
    </Popover>
  );
}

function TablaConAviso({ filas, onEditar }: { filas: OfertaConAviso[]; onEditar: (productoId: Id) => void }) {
  const { message } = App.useApp();
  const aceptar = (x: OfertaConAviso) =>
    api
      .aceptarAvisos(
        x.ofertaId,
        x.avisos.filter((a) => a.tipo !== 'incompleto').map((a) => a.texto),
      )
      .then(() => message.success('Aviso dado por bueno.'))
      .catch((e) => message.error(mensajeDeError(e)));
  return (
    <Table
      rowKey="ofertaId"
      dataSource={filas}
      size="small"
      locale={{ emptyText: 'No hay avisos con este filtro.' }}
      pagination={{ pageSize: 20, showSizeChanger: false }}
      columns={[
        { title: 'Local', dataIndex: 'local', width: 200 },
        {
          title: 'Lo que cargó el local',
          render: (_, x) => (
            <>
              <div>{x.nombre}</div>
              <div className="obx-sec">En el catálogo: {x.producto}</div>
            </>
          ),
        },
        {
          title: 'Aviso',
          width: 420,
          render: (_, x) =>
            x.avisos.map((a, i) => (
              <div key={i} style={{ marginBottom: 4 }}>
                <Tag color={COLOR_AVISO[a.tipo]}>{TEXTO_AVISO[a.tipo]}</Tag>
                <span className="obx-sec">{a.texto}</span>
              </div>
            )),
        },
        {
          title: 'Acciones',
          width: 300,
          render: (_, x) => {
            const tipos = new Set(x.avisos.map((a) => a.tipo));
            const aceptables = x.avisos.some((a) => a.tipo !== 'incompleto');
            return (
              <Space wrap>
                {(tipos.has('incompleto') || tipos.has('contradice_nombre') || tipos.has('tamanio_raro')) && (
                  <Button size="small" onClick={() => onEditar(x.productoId)}>
                    Editar producto
                  </Button>
                )}
                {tipos.has('precio_fuera_de_rango') && <CorregirPrecio ofertaId={x.ofertaId} />}
                {aceptables && (
                  <Popconfirm
                    title="¿Está bien así?"
                    description="El aviso deja de mostrarse. Si el dato cambia, vuelve."
                    okText="Sí, está bien"
                    cancelText="Cancelar"
                    onConfirm={() => aceptar(x)}
                  >
                    <Button size="small" type="link">
                      Está bien así
                    </Button>
                  </Popconfirm>
                )}
              </Space>
            );
          },
        },
      ]}
    />
  );
}

/** Qué le llega a la Consola de cada local, qué llega con aviso y qué queda afuera, con el motivo. */
export default function QueVeLaConsola() {
  const { datos, cargando } = useConsulta(() => lectura.obtenerCatalogoConsola(), []);
  const [motivo, setMotivo] = useState<MotivoExclusion | null>(null);
  const [tipoAviso, setTipoAviso] = useState<TipoAviso | null>(null);
  const [localId, setLocalId] = useState<number | null>(null);
  const [pestania, setPestania] = useState('avisos');
  const [editando, setEditando] = useState<Producto | null>(null);

  const totales = useMemo(() => {
    const r = datos?.resumen ?? [];
    return {
      incluidas: r.reduce((a, x) => a + x.incluidas, 0),
      conAviso: datos?.conAviso.length ?? 0,
      sinStock: r.reduce((a, x) => a + x.sinStockConfirmado, 0),
      afuera: datos?.excluidas.length ?? 0,
      sinZona: r.filter((x) => !x.zona).length,
    };
  }, [datos]);

  const excluidas = (datos?.excluidas ?? []).filter((e) => (!motivo || e.motivo === motivo) && (!localId || e.localId === localId));
  const conAviso = (datos?.conAviso ?? []).filter(
    (x) => (!tipoAviso || x.avisos.some((a) => a.tipo === tipoAviso)) && (!localId || x.localId === localId),
  );
  const editar = (id: Id) => api.obtenerProducto(id).then((p) => p && setEditando(p));
  const verLocal = (id: number, enPestania: string) => {
    setLocalId(id);
    setMotivo(null);
    setTipoAviso(null);
    setPestania(enPestania);
  };

  const filtroLocal = (
    <Select
      allowClear
      placeholder="Todos los locales"
      style={{ width: 280 }}
      value={localId ?? undefined}
      onChange={(v) => setLocalId(v ?? null)}
      options={(datos?.resumen ?? []).map((r) => ({ value: r.localId, label: r.nombre }))}
    />
  );

  return (
    <div className="obx-panel">
      <Typography.Title level={4} style={{ margin: 0 }}>
        Qué ve la Consola
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        A la Consola le llegan las ofertas de locales activos, de productos aprobados que tienen tipo, en la última lista del local y con una presentación que se puede
        pasar a la unidad del tipo. Lo que tiene datos faltantes o algo raro (precio, tamaño, un nombre que no coincide) llega igual, con un aviso,
        y queda acá para revisarlo a mano.
      </Typography.Paragraph>
      <Row gutter={24} style={{ marginBottom: 16 }}>
        <Col>
          <Statistic title="Ofertas que le llegan" value={totales.incluidas} />
        </Col>
        <Col>
          <Statistic title="Llegan con aviso" value={totales.conAviso} />
        </Col>
        <Col>
          <Statistic title="Con stock sin confirmar" value={totales.sinStock} />
        </Col>
        <Col>
          <Statistic title="Quedan afuera" value={totales.afuera} />
        </Col>
        <Col>
          <Statistic title="Locales sin zona" value={totales.sinZona} />
        </Col>
      </Row>
      <Typography.Title level={5}>Por local</Typography.Title>
      <Table
        rowKey="localId"
        loading={cargando && !datos}
        dataSource={datos?.resumen ?? []}
        size="small"
        pagination={false}
        style={{ marginBottom: 24 }}
        columns={[
          {
            title: 'Local',
            render: (_, r) => (
              <>
                {r.nombre} {r.zona ? <Tag>{r.zona}</Tag> : <Tag color="red">Sin zona: no le llega a ningún cliente</Tag>}
              </>
            ),
          },
          { title: 'Ofertas', dataIndex: 'ofertas', width: 90 },
          { title: 'Le llegan', dataIndex: 'incluidas', width: 90 },
          {
            title: 'Con aviso',
            dataIndex: 'conAviso',
            width: 100,
            render: (n: number, r) => (n ? <a onClick={() => verLocal(r.localId, 'avisos')}>{n}</a> : 0),
          },
          { title: 'Stock sin confirmar', dataIndex: 'sinStockConfirmado', width: 150 },
          {
            title: 'Afuera',
            dataIndex: 'excluidas',
            width: 90,
            render: (n: number, r) => (n ? <a onClick={() => verLocal(r.localId, 'afuera')}>{n}</a> : 0),
          },
        ]}
      />
      <Tabs
        activeKey={pestania}
        onChange={setPestania}
        items={[
          {
            key: 'avisos',
            label: `Llegan con aviso (${totales.conAviso})`,
            children: (
              <>
                <Typography.Paragraph type="secondary">
                  Estas ofertas le llegan a la Consola, que muestra el aviso junto al producto. Completá o corregí el dato, o marcá que está bien
                  así.
                </Typography.Paragraph>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                  {filtroLocal}
                  <Select
                    allowClear
                    placeholder="Todos los avisos"
                    style={{ width: 300 }}
                    value={tipoAviso ?? undefined}
                    onChange={(v) => setTipoAviso(v ?? null)}
                    options={(Object.keys(TEXTO_AVISO) as TipoAviso[]).map((t) => ({ value: t, label: TEXTO_AVISO[t] }))}
                  />
                </div>
                <TablaConAviso filas={conAviso} onEditar={editar} />
              </>
            ),
          },
          {
            key: 'afuera',
            label: `Quedan afuera (${totales.afuera})`,
            children: (
              <>
                <div style={{ display: 'flex', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
                  {filtroLocal}
                  <Select
                    allowClear
                    placeholder="Todos los motivos"
                    style={{ width: 360 }}
                    value={motivo ?? undefined}
                    onChange={(v) => setMotivo(v ?? null)}
                    options={(Object.keys(TEXTO_MOTIVO) as MotivoExclusion[]).map((m) => ({ value: m, label: TEXTO_MOTIVO[m] }))}
                  />
                </div>
                <Table
                  rowKey="ofertaId"
                  dataSource={excluidas}
                  size="small"
                  locale={{ emptyText: 'No queda nada afuera.' }}
                  pagination={{ pageSize: 20, showSizeChanger: false }}
                  columns={[
                    { title: 'Local', dataIndex: 'local', width: 220 },
                    { title: 'Lo que cargó el local', dataIndex: 'nombre' },
                    {
                      title: 'Motivo',
                      width: 380,
                      render: (_, e) => (
                        <>
                          <Tag color={COLOR_MOTIVO[e.motivo]}>{TEXTO_MOTIVO[e.motivo]}</Tag>
                          {e.detalle !== TEXTO_MOTIVO[e.motivo] && <div className="obx-sec">{e.detalle}</div>}
                        </>
                      ),
                    },
                    {
                      title: 'Dónde se arregla',
                      width: 180,
                      render: (_, e) => <Link href={DONDE_SE_ARREGLA[e.motivo].ruta}>{DONDE_SE_ARREGLA[e.motivo].texto}</Link>,
                    },
                  ]}
                />
              </>
            ),
          },
        ]}
      />
      {editando && <EditorProducto producto={editando} onCerrar={() => setEditando(null)} />}
    </div>
  );
}
