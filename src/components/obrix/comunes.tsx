"use client";

import { App, Button, Tag, Tooltip } from "antd";
import dayjs from "dayjs";
import type { EstadoProducto } from "@/lib/obrix/dominio/tipos";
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
