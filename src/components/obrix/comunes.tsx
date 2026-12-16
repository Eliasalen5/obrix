"use client";

import { App, Button, Tag, Tooltip } from "antd";
import dayjs from "dayjs";
import type { EstadoProducto, Oferta, OrigenSugerencia } from "@/lib/obrix/dominio/tipos";
import { MAXIMO_COMPARADOR, useComparador } from "./ComparadorProvider";

export function fecha(iso: string | null | undefined): string {
  return iso ? dayjs(iso).format("DD/MM/YYYY") : "—";
}

export function fechaHora(iso: string | null | undefined): string {
  return iso ? dayjs(iso).format("DD/MM/YYYY HH:mm") : "—";
}

export function mensajeDeError(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function EtiquetaProducto({ estado }: { estado: EstadoProducto }) {
  return estado === "aprobado" ? null : (
    <Tooltip title="Lo cargó un local y todavía no se revisó. Se ve en la búsqueda pero no se compara con otros.">
      <Tag color="orange">Sin revisar</Tag>
    </Tooltip>
  );
}

export function BotonComparar({ productoId, size = "small" }: { productoId: number; size?: "small" | "middle" }) {
  const { ids, agregar, quitar } = useComparador();
  const { message } = App.useApp();
  const elegido = ids.includes(productoId);
  return (
    <Button
      size={size}
      onClick={() => {
        if (elegido) quitar(productoId);
        else if (!agregar(productoId)) message.warning(`El comparador acepta hasta ${MAXIMO_COMPARADOR} productos.`);
      }}
    >
      {elegido ? "Quitar del comparador" : "Comparar"}
    </Button>
  );
}

export function EtiquetaOferta({ oferta, tienePendiente }: { oferta: Oferta; tienePendiente: boolean }) {
  return (
    <>
      {oferta.productoId && oferta.estadoEmparejamiento === "revisado" && <Tag color="green">Revisado</Tag>}
      {tienePendiente && <Tag color="blue">En revisión</Tag>}
      {!oferta.productoId && !tienePendiente && <Tag color="red">Sin emparejar</Tag>}
      {!oferta.enUltimaLista && (
        <Tooltip title="No vino en la última lista importada. Decidí si la seguís vendiendo.">
          <Tag color="default">No incluida en la última lista</Tag>
        </Tooltip>
      )}
    </>
  );
}

const ORIGENES: Record<OrigenSugerencia, string> = {
  gtin: "Código de barras",
  texto: "Similitud de texto",
  reglas: "Reglas",
  ia: "IA",
};

export function EtiquetaOrigen({ origen }: { origen: OrigenSugerencia }) {
  return <Tag>{ORIGENES[origen]}</Tag>;
}

export function EtiquetaConfianza({ valor }: { valor: number }) {
  const color = valor >= 0.85 ? "green" : valor >= 0.6 ? "gold" : "red";
  return <Tag color={color}>{Math.round(valor * 100)} %</Tag>;
}
