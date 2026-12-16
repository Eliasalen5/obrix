"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "antd";
import { SECCIONES_ADMIN } from "./secciones";

/** Menú de las secciones del administrador. */
export default function NavegacionAdmin() {
  const pathname = usePathname();
  const activa = SECCIONES_ADMIN.find((s) => pathname === s.href || pathname.startsWith(`${s.href}/`))?.href;
  return (
    <Menu
      mode="horizontal"
      selectedKeys={activa ? [activa] : []}
      style={{ marginBottom: 16, borderRadius: 6 }}
      items={[
        { key: "/dashboard", label: <Link href="/dashboard">Resumen</Link> },
        ...SECCIONES_ADMIN.map((s) => ({ key: s.href, label: <Link href={s.href}>{s.titulo}</Link> })),
      ]}
    />
  );
}
