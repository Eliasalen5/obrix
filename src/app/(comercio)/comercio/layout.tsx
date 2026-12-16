import PaginaObrix from "@/components/obrix/PaginaObrix";

/** Las pantallas de carga del comercio usan Ant Design: van sobre el contenedor claro de Obrix. */
export default function ComercioObrixLayout({ children }: { children: React.ReactNode }) {
  return <PaginaObrix>{children}</PaginaObrix>;
}
