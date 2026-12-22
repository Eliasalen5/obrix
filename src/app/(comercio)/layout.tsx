import { requireComercioSession } from "@/lib/auth/requireComercio";
import { sessionUser } from "@/lib/auth/sessionUser";
import CommerceShell from "@/components/layout/comercio/CommerceShell";

export default async function ComercioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireComercioSession();
  return (
    <CommerceShell
      comercioNombre={sessionUser(session)?.name ?? "Mi comercio"}
    >
      {children}
    </CommerceShell>
  );
}
