export function ocultarChromePublico(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  const esPanel =
    pathname === "/comercio" || pathname.startsWith("/comercio/");
  if (!esPanel) return false;
  const esSolicitud =
    pathname === "/comercio/solicitud" ||
    pathname.startsWith("/comercio/solicitud/");
  return !esSolicitud;
}

/** El chat y los proyectos del cliente ocupan toda la pantalla: llevan la barra, pero no el pie. */
export function ocultarPiePublico(pathname: string | null | undefined): boolean {
  return ocultarChromePublico(pathname) || /^\/cliente\/proyectos?(\/|$)/.test(pathname ?? "");
}
