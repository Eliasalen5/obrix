'use client';

import { useMemo, useState } from 'react';
import { Alert, App, Button, Card, Col, Result, Row, Select, Space, Statistic, Steps, Table, Tabs, Tag, Typography, Upload } from 'antd';
import { DownloadOutlined, InboxOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { api, useReferencias } from './api';
import { mensajeDeError } from '../comunes';
import { descargarFilasConError, descargarPlantilla, leerArchivo, MAXIMO_FILAS, type ArchivoLeido } from '@/lib/obrix/cliente/excel';
import { CAMPOS, camposSinMapear, proponerMapeo, validarFilas, type FilaValidada } from '@/lib/obrix/dominio/importacion';
import { formatoContenido, formatoPesos } from '@/lib/obrix/dominio/unidades';
import type { CampoImportacion, Importacion, MapeoColumnas } from '@/lib/obrix/dominio/tipos';

type Paso = 0 | 1 | 2 | 3;

function TablaFilas({ filas }: { filas: FilaValidada[] }) {
  return (
    <Table
      rowKey="numeroFila"
      size="small"
      dataSource={filas}
      pagination={{ pageSize: 10, showSizeChanger: false }}
      columns={[
        { title: 'Fila', dataIndex: 'numeroFila', width: 60 },
        { title: 'Código', width: 110, render: (_, f) => f.valores?.codigoLocal ?? '' },
        { title: 'Nombre', render: (_, f) => f.valores?.nombre ?? Object.values(f.datos).filter(Boolean).slice(0, 3).join(' · ') },
        { title: 'Precio', width: 120, render: (_, f) => (f.valores ? formatoPesos(f.valores.precio) : '') },
        { title: 'Contenido', width: 110, render: (_, f) => (f.valores ? formatoContenido(f.valores.cantidad, f.valores.unidadCodigo) : '') },
        {
          title: 'Acción',
          width: 110,
          render: (_, f) => (f.accion === 'nueva' ? <Tag color="blue">Nuevo</Tag> : f.accion === 'actualiza' ? <Tag>Actualiza</Tag> : <Tag color="red">No se importa</Tag>),
        },
        {
          title: 'Problemas',
          render: (_, f) => (
            <>
              {f.errores.map((e, i) => (
                <div key={`e${i}`} style={{ color: '#cf1322' }}>
                  {e.columna ? `${e.columna}: ` : ''}
                  {e.mensaje}
                </div>
              ))}
              {f.advertencias.map((e, i) => (
                <div key={`a${i}`} style={{ color: '#ad6800' }}>
                  {e.columna ? `${e.columna}: ` : ''}
                  {e.mensaje}
                </div>
              ))}
            </>
          ),
        },
      ]}
    />
  );
}

export default function ImportarExcel() {
  const referencias = useReferencias();
  const { message } = App.useApp();
  const router = useRouter();
  const navegar = (destino: string) => router.push(destino);
  const [paso, setPaso] = useState<Paso>(0);
  const [nombreArchivo, setNombreArchivo] = useState('');
  const [archivo, setArchivo] = useState<ArchivoLeido | null>(null);
  const [mapeo, setMapeo] = useState<MapeoColumnas>({});
  const [filas, setFilas] = useState<FilaValidada[]>([]);
  const [resultado, setResultado] = useState<Importacion | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  const cargarArchivo = async (f: File) => {
    setTrabajando(true);
    try {
      const leido = await leerArchivo(f);
      if (!leido.filas.length) throw new Error('El archivo no tiene filas con datos debajo de los encabezados.');
      if (leido.filas.length > MAXIMO_FILAS) throw new Error(`El archivo tiene ${leido.filas.length} filas. En el prototipo el máximo es ${MAXIMO_FILAS}.`);
      const guardado = referencias?.local?.mapeoExcel ?? null;
      setNombreArchivo(f.name);
      setArchivo(leido);
      setMapeo(proponerMapeo(leido.encabezados, guardado));
      setPaso(1);
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setTrabajando(false);
    }
  };

  // Carga la lista de ejemplo que viene con la app, sin tener que descargarla
  const usarEjemplo = async () => {
    try {
      const nombre = 'lista-ejemplo-el-tornillo.csv';
      const r = await fetch(`/ejemplos/${nombre}`);
      if (!r.ok) throw new Error('No se pudo abrir la lista de ejemplo.');
      await cargarArchivo(new File([await r.blob()], nombre));
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };

  const faltan = useMemo(() => camposSinMapear(mapeo), [mapeo]);

  const validar = async () => {
    if (!archivo) return;
    try {
      const ofertas = (await api.ofertasDelLocal()).map((o) => o.oferta);
      setFilas(validarFilas(archivo.filas, mapeo, ofertas));
      setPaso(2);
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };

  const confirmar = async () => {
    setTrabajando(true);
    try {
      setResultado(await api.confirmarImportacion(nombreArchivo, mapeo, filas.map((f) => f.datos)));
      setPaso(3);
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setTrabajando(false);
    }
  };

  const reiniciar = () => {
    setArchivo(null);
    setFilas([]);
    setResultado(null);
    setPaso(0);
  };

  const validas = filas.filter((f) => f.estado === 'valida');
  const advertencias = filas.filter((f) => f.estado === 'advertencia');
  const errores = filas.filter((f) => f.estado === 'error');
  const usadas = new Set(Object.values(mapeo));

  return (
    <div className="obx-panel">
      <Steps
        current={paso}
        style={{ marginBottom: 24 }}
        items={[{ title: 'Subir archivo' }, { title: 'Indicar columnas' }, { title: 'Revisar filas' }, { title: 'Listo' }]}
      />

      {paso === 0 && (
        <Row gutter={24}>
          <Col xs={24} md={14}>
            <Upload.Dragger
              accept=".xlsx,.csv"
              showUploadList={false}
              disabled={trabajando}
              beforeUpload={(f) => {
                cargarArchivo(f);
                return false;
              }}
            >
              <p className="ant-upload-drag-icon">
                <InboxOutlined />
              </p>
              <p className="ant-upload-text">Arrastrá tu lista de precios o hacé clic para elegirla</p>
              <p className="ant-upload-hint">Excel (.xlsx) o CSV. La primera fila tiene que tener los nombres de las columnas.</p>
            </Upload.Dragger>
          </Col>
          <Col xs={24} md={10}>
            <Card size="small" title="¿No tenés una lista armada?">
              <Typography.Paragraph>Descargá la plantilla de Obrix, completala y subila. Los precios van con IVA incluido.</Typography.Paragraph>
              <Space direction="vertical">
                <Button icon={<DownloadOutlined />} onClick={() => descargarPlantilla()}>
                  Descargar plantilla Obrix
                </Button>
                <Button onClick={usarEjemplo} disabled={trabajando}>
                  Probar con una lista de ejemplo
                </Button>
                <Button type="link" style={{ paddingLeft: 0 }} href="/ejemplos/lista-ejemplo-el-tornillo.csv" download>
                  Descargar la lista de ejemplo
                </Button>
              </Space>
              <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
                Si ya tenés tu propia lista con otras columnas, subila igual: en el paso siguiente indicás qué columna es cada dato y queda
                guardado para la próxima vez.
              </Typography.Paragraph>
            </Card>
          </Col>
        </Row>
      )}

      {paso === 1 && archivo && (
        <>
          <Typography.Paragraph>
            <b>{nombreArchivo}</b>: {archivo.filas.length} filas. Revisá qué columna de tu archivo corresponde a cada dato. Ya propusimos las que
            reconocimos.
          </Typography.Paragraph>
          <Table
            rowKey="campo"
            size="small"
            pagination={false}
            dataSource={CAMPOS}
            columns={[
              {
                title: 'Dato de Obrix',
                render: (_, c) => (
                  <>
                    {c.etiqueta} {c.obligatorio === 'si' && <Tag color="red">Obligatorio</Tag>}
                    {c.obligatorio === 'si_no_se_lee' && <Tag color="gold">Se lee del nombre si falta</Tag>}
                  </>
                ),
              },
              {
                title: 'Columna de tu archivo',
                width: 280,
                render: (_, c) => (
                  <Select
                    allowClear
                    style={{ width: '100%' }}
                    placeholder="No está en mi archivo"
                    value={mapeo[c.campo]}
                    onChange={(v: string | undefined) => setMapeo({ ...mapeo, [c.campo as CampoImportacion]: v })}
                    options={archivo.encabezados.map((e) => ({ value: e, label: e, disabled: usadas.has(e) && mapeo[c.campo] !== e }))}
                  />
                ),
              },
              {
                title: 'Primeros valores',
                render: (_, c) => (
                  <span className="obx-sec">
                    {mapeo[c.campo]
                      ? archivo.filas
                          .slice(0, 3)
                          .map((f) => f[mapeo[c.campo]!])
                          .join(' · ')
                      : c.formato}
                  </span>
                ),
              },
            ]}
          />
          {faltan.length > 0 && (
            <Alert style={{ marginTop: 12 }} type="warning" showIcon message={`Falta indicar: ${faltan.map((c) => c.etiqueta).join(', ')}.`} />
          )}
          <Space style={{ marginTop: 16 }}>
            <Button onClick={reiniciar}>Elegir otro archivo</Button>
            <Button type="primary" disabled={faltan.length > 0} onClick={validar}>
              Revisar filas
            </Button>
          </Space>
        </>
      )}

      {paso === 2 && (
        <>
          <Row gutter={16} style={{ marginBottom: 16 }}>
            <Col span={6}>
              <Statistic title="Filas leídas" value={filas.length} />
            </Col>
            <Col span={6}>
              <Statistic title="Válidas" value={validas.length} valueStyle={{ color: '#389e0d' }} />
            </Col>
            <Col span={6}>
              <Statistic title="Con advertencias" value={advertencias.length} valueStyle={{ color: '#d48806' }} />
            </Col>
            <Col span={6}>
              <Statistic title="Con errores" value={errores.length} valueStyle={{ color: '#cf1322' }} />
            </Col>
          </Row>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message={`Se van a importar ${validas.length + advertencias.length} filas: ${filas.filter((f) => f.accion === 'nueva').length} nuevas y ${filas.filter((f) => f.accion === 'actualiza').length} que actualizan productos que ya tenés.`}
            description={
              errores.length
                ? 'Las filas con errores no se importan. Podés descargarlas, corregirlas en Excel y subirlas después.'
                : 'Los productos de tu lista que no vengan en este archivo se marcan como «no incluidos en la última lista». No se borran.'
            }
          />
          <Tabs
            items={[
              { key: 'errores', label: `Con errores (${errores.length})`, children: <TablaFilas filas={errores} /> },
              { key: 'advertencias', label: `Con advertencias (${advertencias.length})`, children: <TablaFilas filas={advertencias} /> },
              { key: 'validas', label: `Válidas (${validas.length})`, children: <TablaFilas filas={validas} /> },
            ]}
            defaultActiveKey={errores.length ? 'errores' : advertencias.length ? 'advertencias' : 'validas'}
          />
          <Space style={{ marginTop: 8 }}>
            <Button onClick={() => setPaso(1)}>Volver a las columnas</Button>
            {errores.length > 0 && (
              <Button icon={<DownloadOutlined />} onClick={() => descargarFilasConError(archivo?.encabezados ?? [], filas, nombreArchivo)}>
                Descargar filas con errores
              </Button>
            )}
            <Button type="primary" loading={trabajando} disabled={validas.length + advertencias.length === 0} onClick={confirmar}>
              Importar {validas.length + advertencias.length} filas
            </Button>
          </Space>
        </>
      )}

      {paso === 3 && resultado && (
        <Result
          status="success"
          title="Lista importada"
          subTitle={`${resultado.ofertasNuevas} productos nuevos, ${resultado.ofertasActualizadas} actualizados y ${resultado.ofertasNoIncluidas} que no vinieron en esta lista. ${resultado.filasError} filas con errores no se importaron.`}
          extra={[
            <Button type="primary" key="lista" onClick={() => navegar('/comercio/ofertas')}>
              Ver mis productos
            </Button>,
            <Button key="hist" onClick={() => navegar('/comercio/historial')}>
              Ver historial
            </Button>,
            <Button key="otra" onClick={reiniciar}>
              Importar otro archivo
            </Button>,
          ]}
        >
          {resultado.ofertasNuevas > 0 && (
            <Typography.Paragraph type="secondary" style={{ textAlign: 'center', margin: 0 }}>
              Los productos nuevos ya se ven en la búsqueda. Obrix propuso con qué producto del catálogo corresponde cada uno y el administrador lo
              revisa.
            </Typography.Paragraph>
          )}
        </Result>
      )}
    </div>
  );
}
