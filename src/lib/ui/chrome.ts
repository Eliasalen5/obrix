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
