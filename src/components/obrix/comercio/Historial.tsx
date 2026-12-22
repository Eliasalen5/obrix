'use client';

import { Table, Tag, Typography } from 'antd';
import { cruda } from './api';
import { useConsulta } from '../useConsulta';
import { fechaHora } from '../comunes';
import type { Importacion } from '@/lib/obrix/dominio/tipos';

function FilasConProblemas({ importacion }: { importacion: Importacion }) {
  const { datos } = useConsulta(() => cruda.obtenerFilasImportacion(importacion.id), [importacion.id]);
  const conProblemas = (datos ?? []).filter((f) => f.errores.length || f.advertencias.length);
  if (!conProblemas.length) return <Typography.Text type="secondary">Todas las filas se importaron sin observaciones.</Typography.Text>;
  return (
    <Table
      rowKey="id"
      size="small"
      dataSource={conProblemas}
      pagination={{ pageSize: 10, showSizeChanger: false }}
      columns={[
        { title: 'Fila', dataIndex: 'numeroFila', width: 60 },
        {
          title: 'Datos',
          render: (_, f) => (
            <span className="obx-sec">
              {Object.values(f.datos)
                .filter(Boolean)
                .slice(0, 4)
                .join(' · ')}
            </span>
          ),
        },
        { title: 'Resultado', width: 130, render: (_, f) => (f.errores.length ? <Tag color="red">No se importó</Tag> : <Tag color="gold">Con advertencia</Tag>) },
        {
          title: 'Detalle',
          render: (_, f) => [...f.errores, ...f.advertencias].map((p, i) => <div key={i}>{(p.columna ? `${p.columna}: ` : '') + p.mensaje}</div>),
        },
      ]}
    />
  );
}

export default function Historial() {
  const { datos, cargando } = useConsulta(() => cruda.obtenerImportaciones(), []);
  return (
    <div className="obx-panel">
      <Typography.Title level={4}>Historial de importaciones</Typography.Title>
      <Table
        rowKey="id"
        loading={cargando && !datos}
        dataSource={datos ?? []}
        locale={{ emptyText: 'Todavía no importaste ninguna lista.' }}
        expandable={{ expandedRowRender: (i) => <FilasConProblemas importacion={i} /> }}
        columns={[
          { title: 'Fecha', width: 150, render: (_, i) => fechaHora(i.createdAt) },
          { title: 'Archivo', dataIndex: 'archivoNombre' },
          { title: 'Filas', dataIndex: 'filasTotales', width: 80 },
          { title: 'Nuevos', dataIndex: 'ofertasNuevas', width: 90 },
          { title: 'Actualizados', dataIndex: 'ofertasActualizadas', width: 110 },
          { title: 'No incluidos', dataIndex: 'ofertasNoIncluidas', width: 110 },
          { title: 'Advertencias', dataIndex: 'filasAdvertencia', width: 110 },
          { title: 'Errores', width: 90, render: (_, i) => (i.filasError ? <Tag color="red">{i.filasError}</Tag> : 0) },
        ]}
      />
    </div>
  );
}
