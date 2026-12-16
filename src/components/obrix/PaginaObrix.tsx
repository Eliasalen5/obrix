import "./estilos.css";

/** Contenedor de las pantallas de Obrix: fondo claro, ancho máximo y márgenes. */
export default function PaginaObrix({ children }: { children: React.ReactNode }) {
  return (
    <div className="obx-pagina">
      <div className="obx-contenido">{children}</div>
    </div>
  );
}
