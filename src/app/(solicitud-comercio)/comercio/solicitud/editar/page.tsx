import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/options";
import { ROLES } from "@/lib/auth/constants";
import { prisma } from "@/lib/prisma";
import SolicitudComercioForm from "@/components/forms/SolicitudComercioForm";

const CALLBACK = "/comercio/solicitud/editar";

export default async function EditarSolicitudComercioPage() {
  const session = await getServerSession(authOptions);
  const user = session?.user as { id?: string; role?: string } | undefined;

  if (!session || !user?.id) {
    redirect(`/ingresar?callbackUrl=${encodeURIComponent(CALLBACK)}`);
  }

  if (user.role === ROLES.ADMIN) {
    redirect("/dashboard");
  }

  if (user.role !== ROLES.CLIENTE) {
    redirect("/comercio/solicitud");
  }

  const solicitud = await prisma.solicitudAltaComercio.findUnique({
    where: { solicitanteId: user.id },
    include: {
      solicitante: { select: { email: true, nombre: true } },
    },
  });

  if (!solicitud || solicitud.estado !== "RECHAZADA") {
    redirect("/comercio/solicitud");
  }

  const categorias = Array.isArray(solicitud.categorias)
    ? solicitud.categorias
        .filter((c): c is { categoriaId: string; subcategoriaId?: string } =>
          typeof c === "object" && c !== null && "categoriaId" in c
        )
        .map((c) => ({ categoriaId: c.categoriaId, subcategoriaId: c.subcategoriaId }))
    : [];

  return (
    <SolicitudComercioForm
      reintento
      datosIniciales={{
        nombreTitular: solicitud.solicitante.nombre,
        email: solicitud.solicitante.email,
        telefonoTitular: solicitud.telefonoTitular,
        nombreFantasia: solicitud.nombreFantasia,
        razonSocial: solicitud.razonSocial,
        cuit: solicitud.cuit,
        direccion: {
          direccion: solicitud.direccion,
          provincia: solicitud.provincia,
          localidad: solicitud.localidad,
          lat: solicitud.lat,
          lng: solicitud.lng,
          direccionConfirmada: true,
        },
        telefonoComercial: solicitud.telefonoComercial,
        telefonoComercialEsTitular: false,
        categorias,
      }}
    />
  );
}