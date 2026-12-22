import type { Perfil } from "@/lib/services/cuenta.service";
import type { CambioEmailInput, CambioPasswordInput, PerfilInput } from "@/lib/validators/auth";
import type { Zona } from "@/lib/zonas";
import { request } from "./httpClient";

const BASE = "/api/v1/cuenta";

const put = (cuerpo: unknown): RequestInit => ({ method: "PUT", body: JSON.stringify(cuerpo) });

export const cuentaApi = {
  guardarPerfil: (datos: PerfilInput) => request<Perfil>(BASE, put(datos)),
  cambiarEmail: (datos: CambioEmailInput) => request<Perfil>(`${BASE}/email`, put(datos)),
  cambiarPassword: (datos: CambioPasswordInput) => request<{ ok: true }>(`${BASE}/password`, put(datos)),
  obtenerZona: () => request<{ zona: Zona | null }>(`${BASE}/zona`),
  guardarZona: (zona: Zona) => request<{ zona: Zona }>(`${BASE}/zona`, { method: "PUT", body: JSON.stringify({ zona }) }),
};
