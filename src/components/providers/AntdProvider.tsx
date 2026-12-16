"use client";

// Ant Design en Next (App Router): estilos del servidor sin parpadeo (registry), compatibilidad
// con React 19, textos en español y tema naranja/negro de Obrix.
import "@ant-design/v5-patch-for-react-19";
import { AntdRegistry } from "@ant-design/nextjs-registry";
import { App as AntApp, ConfigProvider } from "antd";
import esES from "antd/locale/es_ES";
import dayjs from "dayjs";
import "dayjs/locale/es";
import { temaObrix } from "@/lib/ui/temaObrix";

dayjs.locale("es");

export default function AntdProvider({ children }: { children: React.ReactNode }) {
  return (
    <AntdRegistry>
      <ConfigProvider locale={esES} theme={temaObrix}>
        <AntApp component={false}>{children}</AntApp>
      </ConfigProvider>
    </AntdRegistry>
  );
}
