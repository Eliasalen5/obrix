import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { PageHeader } from "@/components/ui";
import { authOptions } from "@/lib/auth/options";
import { ROLES } from "@/lib/auth/constants";
import { sessionUser } from "@/lib/auth/sessionUser";
import { cuentaService } from "@/lib/services/cuenta.service";
import PerfilForm from "./PerfilForm";

/** Perfil del usuario de la sesión. La misma pantalla para los tres roles, cada uno dentro de su área. */
export default async function PaginaPerfil() {
  const usuario = sessionUser(await getServerSession(authOptions));
  const perfil = usuario?.id ? await cuentaService.obtenerPerfil(usuario.id) : null;
  if (!perfil) redirect("/ingresar");
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Mi perfil" description="Tus datos personales y cómo ingresás a Obrix." />
      <PerfilForm inicial={perfil} conZona={usuario?.role === ROLES.CLIENTE} />
    </div>
  );
}
