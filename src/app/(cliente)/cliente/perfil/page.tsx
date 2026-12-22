import type { Metadata } from "next";
import PaginaPerfil from "@/components/cuenta/PaginaPerfil";

export const metadata: Metadata = { title: "Mi perfil | Obrix" };
export const dynamic = "force-dynamic";

export default function Page() {
  return <PaginaPerfil />;
}
