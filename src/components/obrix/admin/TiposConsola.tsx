'use client';

import { useMemo, useState } from 'react';
import { App, Input, Select, Space, Switch, Table, Tag, Typography } from 'antd';
import { api, cruda, useConsulta } from './api';
import { mensajeDeError } from '../comunes';
import { SelectorCategoria } from './Formularios';
import { normalizarTexto } from '@/lib/obrix/dominio/normalizar';
import type { Id } from '@/lib/obrix/dominio/tipos';

const RUBROS: Record<string, string> = {
  corralon: 'Corralón',
  pintureria: 'Pinturería',
  ferreteria: 'Ferretería',
  sanitarios: 'Sanitarios',
  ceramicas: 'Cerámicas',
  electricidad: 'Electricidad',
  maderera: 'Maderera',
};

/** Tipos de la Consola: dónde cae cada uno en el catálogo y si está en uso. */
export default function TiposConsola() {
  const { message } = App.useApp();
  const { datos, cargando } = useConsulta(() => cruda.obtenerTipos(), []);
  const [texto, setTexto] = useState('');
  const [rubro, setRubro] = useState<string | null>(null);

  const filas = useMemo(() => {
    const t = normalizarTexto(texto);
    return (datos ?? []).filter(
      (x) => (!rubro || x.tipo.rubro === rubro) && (!t || normalizarTexto(`${x.tipo.nombre} ${x.tipo.familia} ${x.ruta ?? ''} ${x.tipo.id}`).includes(t)),
    );
  }, [datos, texto, rubro]);

  const guardar = (id: string, cambios: Parameters<typeof api.guardarTipo>[1], aviso: string) =>
    api
      .guardarTipo(id, cambios)
      .then(() => message.success(aviso))
      .catch((e) => message.error(mensajeDeError(e)));

  return (
    <div className="obx-panel">
      <Typography.Title level={4} style={{ margin: 0 }}>
        Tipos de la Consola ({datos?.length ?? 0})
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
        Son las cosas que la Consola sabe buscar y calcular. Cada producto del catálogo apunta a un tipo, y cada tipo cae en una categoría. Las
        cuentas (rendimiento, desperdicio, presentaciones) siguen en el motor; acá se edita dónde cae cada tipo y si se usa.
      </Typography.Paragraph>
      <Space style={{ marginBottom: 12 }} wrap>
        <Input.Search placeholder="Buscar tipo o categoría" allowClear style={{ width: 300 }} onChange={(e) => setTexto(e.target.value)} />
        <Select
          allowClear
          placeholder="Todos los rubros"
          style={{ width: 200 }}
          value={rubro ?? undefined}
          onChange={(v) => setRubro(v ?? null)}
          options={Object.entries(RUBROS).map(([value, label]) => ({ value, label }))}
        />
      </Space>
      <Table
        rowKey={(x) => x.tipo.id}
        loading={cargando && !datos}
        dataSource={filas}
        size="middle"
        pagination={{ pageSize: 25, showSizeChanger: false }}
        columns={[
          {
            title: 'Tipo',
            render: (_, x) => (
              <>
                <div>{x.tipo.nombre}</div>
                <div className="obx-sec">
                  {RUBROS[x.tipo.rubro] ?? x.tipo.rubro} · {x.tipo.familia} · se mide en {x.tipo.unidadBase}
                </div>
              </>
            ),
          },
          {
            title: 'Categoría del catálogo',
            width: 340,
            render: (_, x) => (
              <SelectorCategoria
                value={x.tipo.categoriaId ?? undefined}
                allowClear={false}
                onChange={(v: Id | undefined) => v && v !== x.tipo.categoriaId && guardar(x.tipo.id, { categoriaId: v }, 'Categoría actualizada.')}
              />
            ),
          },
          {
            title: 'Atributos fijos',
            width: 220,
            render: (_, x) => {
              const fijos = Object.entries(x.tipo.atributosFijos);
              return fijos.length ? (
                fijos.map(([k, v]) => (
                  <Tag key={k}>
                    {k}: {String(v)}
                  </Tag>
                ))
              ) : (
                <span className="obx-sec">—</span>
              );
            },
          },
          { title: 'Productos', width: 100, dataIndex: 'productos', sorter: (a, b) => a.productos - b.productos },
          {
            title: 'En uso',
            width: 90,
            render: (_, x) => (
              <Switch
                checked={x.tipo.activo}
                onChange={(activo) => guardar(x.tipo.id, { activo }, activo ? 'El tipo vuelve a usarse.' : 'El tipo deja de usarse: sus productos no le llegan a la Consola.')}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
