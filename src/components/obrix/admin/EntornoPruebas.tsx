'use client';

import { useMemo, useState } from 'react';
import { Alert, App, Button, Card, Col, Collapse, Input, Popconfirm, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import Link from 'next/link';
import { mensajeDeError } from '../comunes';
import type { CasoDePrueba, EntornoDePruebas, ResultadoCargaPruebas } from '@/lib/api/obrixAdminClient';
import type { EtapaPrueba, GrupoPrueba, LineaInforme } from '@/lib/obrix/servidor/pruebas';
import { api, cruda, useConsulta } from './api';
import { RazonesRevision } from './ColaRevision';

function textoEscenario(e: CasoDePrueba): string {
  if (e.aMano) return `${e.aMano.nombre} · $ ${e.aMano.precio} · categoría «${e.aMano.categoria}» · carga a mano`;
  const x = e.fila!;
  return [
    x.nombre || '(sin nombre)',
    x.precio ? `$ ${x.precio}` : '(sin precio)',
    x.marca && `marca ${x.marca}`,
    x.ean && `EAN ${x.ean}`,
    (x.cantidad || x.unidad) && `${x.cantidad ?? ''} ${x.unidad ?? ''}`.trim(),
    x.categoria && `categoría «${x.categoria}»`,
    x.stock && `stock «${x.stock}»`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function TagGrupo({ grupo, grupos }: { grupo: GrupoPrueba; grupos: EntornoDePruebas['grupos'] }) {
  return <Tag color={grupos[grupo].color}>{grupos[grupo].titulo}</Tag>;
}

/** Lo que pasó con una línea: la etapa a la que llegó y por qué. */
function Resultado({ l, etapas }: { l: LineaInforme; etapas: EntornoDePruebas['etapas'] }) {
  const etapa = etapas[l.etapa];
  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      <div>
        <Tag color={etapa.color}>{etapa.texto}</Tag>
        {l.producto && <span className="obx-sec">como «{l.producto}»</span>}
      </div>
      {l.errores.map((e, i) => (
        <div key={`e${i}`}>
          <Tag color="red">Error de carga</Tag> {e.mensaje}
        </div>
      ))}
      {l.advertencias.map((e, i) => (
        <div key={`a${i}`}>
          <Tag color="orange">Advertencia de carga</Tag> {e.mensaje}
        </div>
      ))}
      {l.razones.length > 0 && <RazonesRevision razones={l.razones} />}
      {l.avisos.map((a, i) => (
        <div key={`v${i}`}>
          <Tag color="gold">Aviso en la Consola</Tag> {a}
        </div>
      ))}
      {l.afuera && (
        <div>
          <Tag color="volcano">Por qué no llega</Tag> {l.afuera}
        </div>
      )}
    </Space>
  );
}

function Casos({ entorno, onCargado }: { entorno: EntornoDePruebas; onCargado: (r: ResultadoCargaPruebas) => void }) {
  const { message } = App.useApp();
  const [seleccion, setSeleccion] = useState<string[]>(() => entorno.escenarios.map((e) => e.clave));
  const [propias, setPropias] = useState('');
  const [cargando, setCargando] = useState(false);
  const cantidadPropias = useMemo(() => propias.split(/\r?\n/).filter((l) => l.trim()).length, [propias]);
  const total = seleccion.length + cantidadPropias;

  const cargar = async () => {
    setCargando(true);
    try {
      const r = await api.cargarPruebas(seleccion, propias);
      onCargado(r);
      message.success(`Se cargaron ${r.lineas} líneas en el local de pruebas.`);
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <Card title="1. Elegí qué cargar" size="small" style={{ marginBottom: 16 }}>
      <Table
        size="small"
        rowKey="clave"
        dataSource={entorno.escenarios}
        pagination={false}
        scroll={{ y: 360 }}
        rowSelection={{ selectedRowKeys: seleccion, onChange: (k) => setSeleccion(k as string[]) }}
        columns={[
          { title: 'Grupo', width: 190, render: (_, e) => <TagGrupo grupo={e.grupo} grupos={entorno.grupos} /> },
          { title: 'Código', width: 100, render: (_, e) => e.codigo || <span className="obx-sec">(vacío)</span> },
          { title: 'Lo que carga el local', render: (_, e) => textoEscenario(e) },
          { title: 'Qué prueba', render: (_, e) => e.prueba },
        ]}
      />
      <Collapse
        style={{ marginTop: 12 }}
        items={[
          {
            key: 'propias',
            label: `Tus propias líneas${cantidadPropias ? ` (${cantidadPropias})` : ''}`,
            children: (
              <>
                <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
                  Una línea por producto, separando los datos con punto y coma, en este orden: nombre; precio; marca; código de barras; cantidad; unidad;
                  categoría. Podés dejar cualquiera vacío para ver qué pasa. El código del local se pone solo (PROPIA-001, PROPIA-002…).
                </Typography.Paragraph>
                <Input.TextArea
                  rows={5}
                  value={propias}
                  onChange={(e) => setPropias(e.target.value)}
                  placeholder={'Látex exterior blanco 10 L; 54000; Sherwin Williams\nTornillo T1 punta mecha; ; ; ; 100; unidad\nCaño PVC 110 mm x 4 m; 18000; Tigre; 7791234567890'}
                />
              </>
            ),
          },
        ]}
      />
      <Space style={{ marginTop: 12 }} wrap>
        <Popconfirm
          title="¿Cargar en el local de pruebas?"
          description="Se borra lo que haya cargado antes el local de pruebas y se cargan las líneas elegidas. Los demás locales no se tocan."
          okText="Cargar"
          cancelText="Cancelar"
          onConfirm={cargar}
          disabled={!total}
        >
          <Button type="primary" loading={cargando} disabled={!total}>
            Cargar {total} {total === 1 ? 'línea' : 'líneas'} en el local de pruebas
          </Button>
        </Popconfirm>
        <Button onClick={() => setSeleccion(entorno.escenarios.map((e) => e.clave))}>Elegir todas</Button>
        <Button onClick={() => setSeleccion([])}>Ninguna</Button>
      </Space>
    </Card>
  );
}

const ORDEN_ETAPAS: EtapaPrueba[] = ['rechazada_en_la_carga', 'en_revision', 'rechazada_en_revision', 'afuera', 'en_consola_con_aviso', 'en_consola'];

function Informe({ entorno }: { entorno: EntornoDePruebas }) {
  const datos = entorno.informe;
  const cargando = false;
  const [etapa, setEtapa] = useState<EtapaPrueba | null>(null);
  const [grupo, setGrupo] = useState<GrupoPrueba | 'propias' | null>(null);
  const lineas = datos ?? [];
  const cuenta = (e: EtapaPrueba) => lineas.filter((l) => l.etapa === e).length;
  const visibles = lineas.filter(
    (l) => (!etapa || l.etapa === etapa) && (!grupo || (grupo === 'propias' ? !l.escenario : l.escenario?.grupo === grupo)),
  );

  return (
    <Card title="2. Qué pasó con cada línea" size="small">
      <Typography.Paragraph type="secondary">
        Se actualiza al volver a esta pantalla: si revisás una línea en la <Link href="/dashboard/revision">cola de revisión</Link>, acá ves a dónde llegó. Lo que le llega a la Consola
        con aviso aparece también en <Link href="/dashboard/consola">Qué ve la Consola</Link>.
      </Typography.Paragraph>
      <Row gutter={16} style={{ marginBottom: 12 }}>
        <Col>
          <Statistic title="Líneas" value={lineas.length} />
        </Col>
        {ORDEN_ETAPAS.map((e) => (
          <Col key={e}>
            <Statistic title={entorno.etapas[e].texto} value={cuenta(e)} />
          </Col>
        ))}
      </Row>
      <Space style={{ marginBottom: 12 }} wrap>
        <Select
          allowClear
          placeholder="Todas las etapas"
          style={{ width: 280 }}
          value={etapa}
          onChange={(v) => setEtapa(v ?? null)}
          options={ORDEN_ETAPAS.map((e) => ({ value: e, label: `${entorno.etapas[e].texto} (${cuenta(e)})` }))}
        />
        <Select
          allowClear
          placeholder="Todos los grupos"
          style={{ width: 240 }}
          value={grupo}
          onChange={(v) => setGrupo(v ?? null)}
          options={[
            ...(Object.keys(entorno.grupos) as GrupoPrueba[]).map((g) => ({ value: g, label: entorno.grupos[g].titulo })),
            { value: 'propias', label: 'Tus propias líneas' },
          ]}
        />
      </Space>
      <Table
        rowKey="clave"
        loading={cargando && !datos}
        dataSource={visibles}
        locale={{ emptyText: lineas.length ? 'Ninguna con este filtro.' : 'Todavía no cargaste nada en el local de pruebas.' }}
        pagination={{ pageSize: 25, showSizeChanger: false }}
        columns={[
          {
            title: 'Línea',
            width: '30%',
            render: (_, l) => (
              <>
                <div>
                  <b>{l.codigo || '(sin código)'}</b> {l.escenario ? <TagGrupo grupo={l.escenario.grupo} grupos={entorno.grupos} /> : <Tag>Propia</Tag>}
                </div>
                <div>{l.cargado}</div>
                {l.escenario && <div className="obx-sec">Prueba: {l.escenario.prueba}</div>}
              </>
            ),
          },
          { title: 'Resultado', render: (_, l) => <Resultado l={l} etapas={entorno.etapas} /> },
        ]}
      />
    </Card>
  );
}

export default function EntornoPruebas() {
  const { message } = App.useApp();
  const [ultima, setUltima] = useState<ResultadoCargaPruebas | null>(null);
  const { datos: entorno, error } = useConsulta(() => cruda.obtenerPruebas(), []);
  if (error) return <Alert type="error" showIcon message={error} />;
  if (!entorno) return null;
  const hayLocal = entorno.localId !== null;

  return (
    <div className="obx-panel">
      <Row gutter={24} align="middle" style={{ marginBottom: 16 }}>
        <Col flex="auto">
          <Typography.Title level={4} style={{ margin: 0 }}>
            Entorno de pruebas
          </Typography.Title>
          <Typography.Text type="secondary">
            Carga productos de todo tipo en un local aparte, «{entorno.nombreLocal}», por el mismo camino que una lista real: la validación de la
            carga, la cola de revisión, los controles y la Consola. Hay casos bien cargados, con datos faltantes, mal cargados y que no se pueden clasificar,
            y podés sumar los tuyos. Los demás locales no se tocan.
          </Typography.Text>
        </Col>
        <Col>
          <Popconfirm
            title="¿Quitar el local de pruebas?"
            description="Se borran el local de pruebas, sus líneas, sus propuestas en la cola y los productos nuevos que creó."
            okText="Quitar"
            cancelText="Cancelar"
            okButtonProps={{ danger: true }}
            disabled={!hayLocal}
            onConfirm={() =>
              api
                .quitarPruebas()
                .then(() => {
                  setUltima(null);
                  message.success('Se quitó el local de pruebas.');
                })
                .catch((e) => message.error(mensajeDeError(e)))
            }
          >
            <Button danger disabled={!hayLocal}>
              Quitar el local de pruebas
            </Button>
          </Popconfirm>
        </Col>
      </Row>
      {ultima && ultima.rechazadasAMano.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Algunas cargas a mano no se pudieron guardar"
          description={ultima.rechazadasAMano.map((r) => (
            <div key={r.codigo}>
              {r.codigo}: {r.motivo}
            </div>
          ))}
        />
      )}
      <Casos entorno={entorno} onCargado={setUltima} />
      <Informe entorno={entorno} />
    </div>
  );
}
