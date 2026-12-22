'use client';

import { useState } from 'react';
import { Alert, App, Button, Popconfirm, Space, Table, Tag, Typography } from 'antd';
import Link from 'next/link';
import { api, useConsulta } from './api';
import { obrixAdminApi, type LocalAdmin } from '@/lib/api/obrixAdminClient';
import { mensajeDeError } from '../comunes';

const COLOR: Record<LocalAdmin['estado'], string> = { pendiente: 'orange', activo: 'green', suspendido: 'red' };

/** Locales registrados: los nuevos esperan acá hasta que el administrador los activa. */
export default function Locales() {
  const { message } = App.useApp();
  const { datos, cargando, error } = useConsulta(() => obrixAdminApi.obtenerLocales(), []);
  const [trabajando, setTrabajando] = useState<number | null>(null);

  async function cambiar(l: LocalAdmin, estado: LocalAdmin['estado']) {
    setTrabajando(l.id);
    try {
      await api.actualizarEstadoLocal(l.id, estado);
      message.success(estado === 'activo' ? `"${l.nombre}" quedó activo` : estado === 'suspendido' ? `"${l.nombre}" quedó suspendido` : `"${l.nombre}" volvió a pendiente`);
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setTrabajando(null);
    }
  }

  const pendientes = (datos ?? []).filter((l) => l.estado === 'pendiente').length;

  return (
    <div>
      <Typography.Title level={3} style={{ marginTop: 0 }}>Locales</Typography.Title>
      <Typography.Paragraph type="secondary">
        Un comercio nuevo entra como pendiente: puede ingresar, pero no cargar productos hasta que lo actives.
      </Typography.Paragraph>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
      {pendientes > 0 && <Alert type="warning" showIcon message={`${pendientes} ${pendientes === 1 ? 'comercio espera' : 'comercios esperan'} tu aprobación`} style={{ marginBottom: 12 }} />}
      <Table<LocalAdmin>
        rowKey="id"
        size="small"
        loading={cargando}
        dataSource={datos ?? []}
        pagination={{ pageSize: 20, hideOnSinglePage: true }}
        scroll={{ x: 900 }}
        columns={[
          {
            title: 'Comercio',
            render: (_, l) => (
              <div>
                <b>{l.nombre}</b>
                <div style={{ fontSize: 12, opacity: 0.65 }}>{[l.razonSocial, l.cuit && `CUIT ${l.cuit}`].filter(Boolean).join(' · ')}</div>
              </div>
            ),
          },
          { title: 'Dirección', render: (_, l) => l.direccion || '—' },
          { title: 'Zona', render: (_, l) => l.zona || '—' },
          {
            title: 'Titular',
            render: (_, l) =>
              l.usuarios.length ? (
                l.usuarios.map((u) => (
                  <div key={u.email}>
                    {u.nombre}
                    <div style={{ fontSize: 12, opacity: 0.65 }}>{[u.email, u.telefono].filter(Boolean).join(' · ')}</div>
                  </div>
                ))
              ) : (
                '—'
              ),
          },
          { title: 'Productos', dataIndex: 'ofertas', align: 'right' },
          { title: 'Alta', dataIndex: 'createdAt', render: (v: string) => new Date(v).toLocaleDateString('es-AR') },
          { title: 'Estado', dataIndex: 'estado', render: (e: LocalAdmin['estado']) => <Tag color={COLOR[e]}>{e}</Tag> },
          {
            title: '',
            render: (_, l) => (
              <Space>
                <Link href={`/dashboard/locales/${l.id}`}>
                  <Button size="small">Productos</Button>
                </Link>
                {l.estado !== 'activo' && (
                  <Button type="primary" size="small" loading={trabajando === l.id} onClick={() => cambiar(l, 'activo')}>
                    Activar
                  </Button>
                )}
                {l.estado !== 'suspendido' && (
                  <Popconfirm title="¿Suspender este comercio?" description="No va a poder cargar productos." okText="Suspender" cancelText="Cancelar" onConfirm={() => cambiar(l, 'suspendido')}>
                    <Button size="small" danger loading={trabajando === l.id}>Suspender</Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          },
        ]}
      />
    </div>
  );
}
