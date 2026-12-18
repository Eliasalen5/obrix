import type { Zona } from "@/lib/zonas";
import { request } from "./httpClient";

const BASE = "/api/v1/cuenta";

export const cuentaApi = {
  obtenerZona: () => request<{ zona: Zona | null }>(`${BASE}/zona`),
  guardarZona: (zona: Zona) => request<{ zona: Zona }>(`${BASE}/zona`, { method: "PUT", body: JSON.stringify({ zona }) }),
};
