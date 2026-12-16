'use client';

import { useEffect } from 'react';
import { Alert, App, Button, Descriptions, Form, InputNumber, Space, Typography } from 'antd';
import { api, useReferencias } from './api';
import { mensajeDeError } from '../comunes';

interface Valores {
  lat: number | null;
  lng: number | null;
}

/** Datos del local que usa la Consola: por ahora, la ubicación para calcular la distancia al cliente. */
export default function DatosLocal() {
  const { message } = App.useApp();
  const [form] = Form.useForm<Valores>();
  const local = useReferencias()?.local;

  useEffect(() => {
    if (local) form.setFieldsValue({ lat: local.lat, lng: local.lng });
  }, [local, form]);

  if (!local) return null;

  const guardar = async (v: Valores) => {
    try {
      await api.guardarUbicacion(v.lat ?? null, v.lng ?? null);
      message.success('Ubicación guardada.');
    } catch (e) {
      message.error(mensajeDeError(e));
    }
  };

  return (
    <div className="obx-panel" style={{ maxWidth: 720 }}>
      <Typography.Title level={4}>Datos del local</Typography.Title>
      <Descriptions column={1} size="small" bordered style={{ marginBottom: 24 }}>
        <Descriptions.Item label="Nombre">{local.nombre}</Descriptions.Item>
        <Descriptions.Item label="Dirección">{[local.direccion, local.localidad].filter(Boolean).join(', ') || '—'}</Descriptions.Item>
        <Descriptions.Item label="Teléfono">{local.telefono || '—'}</Descriptions.Item>
      </Descriptions>
      <Typography.Title level={5}>Ubicación</Typography.Title>
      <Typography.Paragraph type="secondary">
        La Consola la usa para mostrarle al cliente a qué distancia queda el local. Se carga a mano: en Google Maps, hacé clic derecho sobre el
        local y copiá los dos números que aparecen arriba (latitud y longitud).
      </Typography.Paragraph>
      {local.lat === null && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="Este local no tiene ubicación: la Consola lo muestra sin distancia y no lo puede ordenar por cercanía."
        />
      )}
      <Form form={form} layout="vertical" onFinish={guardar}>
        <Space size={16} wrap>
          <Form.Item name="lat" label="Latitud" extra="Ejemplo: -34.6835">
            <InputNumber style={{ width: 200 }} min={-90} max={90} step={0.0001} precision={6} />
          </Form.Item>
          <Form.Item name="lng" label="Longitud" extra="Ejemplo: -58.5603">
            <InputNumber style={{ width: 200 }} min={-180} max={180} step={0.0001} precision={6} />
          </Form.Item>
        </Space>
        <Space>
          <Button type="primary" htmlType="submit">
            Guardar ubicación
          </Button>
          <Button onClick={() => guardar({ lat: null, lng: null }).then(() => form.setFieldsValue({ lat: null, lng: null }))}>
            Quitar ubicación
          </Button>
        </Space>
      </Form>
    </div>
  );
}
