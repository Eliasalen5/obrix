"use client";

import { useNuevoProyecto } from "./VistaProyectos";

export default function BotonNuevoProyecto() {
  return (
    <button type="button" className="prim" onClick={useNuevoProyecto()}>
      Nuevo proyecto
    </button>
  );
}
