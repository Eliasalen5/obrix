import { request } from "./httpClient";

const BASE = "/api/v1/proyectos";

export const proyectoApi = {
  borrar: (id: string) => request<void>(`${BASE}/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
