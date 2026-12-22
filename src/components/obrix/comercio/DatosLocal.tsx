'use client';

import { useState } from 'react';
import { Alert, App, Button, Descriptions, Select, Space, Typography } from 'antd';
import { esZona, ZONAS, type Zona } from '@/lib/zonas';
import { api, useReferencias } from './api';
import { mensajeDeError } from '../comunes';

/** Datos del local que usa la Consola: la zona (solo se lo recomienda a clientes de la misma zona). */
export default function DatosLocal() {
  const { message } = App.useApp();
  const local = useReferencias()?.local;
  // undefined = todavía vale la zona que vino con el local
  const [elegida, setZona] = useState<Zona | undefined>();
  const [guardadaAhora, setGuardada] = useState<Zona | undefined>();
  const [guardando, setGuardando] = useState(false);

  if (!local) return null;
  const inicial = esZona(local.zona) ? local.zona : null;
  const zona = elegida ?? inicial;
  const guardada = guardadaAhora ?? inicial;

  const guardar = async () => {
    if (!zona) return;
    setGuardando(true);
    try {
      await api.guardarZona(zona);
      setGuardada(zona);
      message.success('Zona guardada.');
    } catch (e) {
      message.error(mensajeDeError(e));
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="obx-panel" style={{ maxWidth: 720 }}>
      <Typography.Title level={4}>Datos del local</Typography.Title>
      <Descriptions column={1} size="small" bordered style={{ marginBottom: 24 }}>
        <Descriptions.Item label="Nombre">{local.nombre}</Descriptions.Item>
        <Descriptions.Item label="Dirección">{local.direccion || '—'}</Descriptions.Item>
        <Descriptions.Item label="Teléfono">{local.telefono || '—'}</Descriptions.Item>
      </Descriptions>
      <Typography.Title level={5}>Zona</Typography.Title>
      <Typography.Paragraph type="secondary">
        La Consola le recomienda tu local a los clientes de esta zona. Si la cambiás, dejás de aparecer para los de la zona anterior.
      </Typography.Paragraph>
      {!guardada && (
        <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Este local no tiene zona: la Consola no lo recomienda a ningún cliente." />
      )}
      <Space wrap>
        <Select<Zona>
          style={{ width: 240 }}
          placeholder="Elegí la zona"
          value={zona ?? undefined}
          onChange={setZona}
          options={ZONAS.map((z) => ({ value: z, label: z }))}
          aria-label="Zona del local"
        />
        <Button type="primary" onClick={guardar} loading={guardando} disabled={!zona || zona === guardada}>
          Guardar zona
        </Button>
      </Space>
    </div>
  );
}
