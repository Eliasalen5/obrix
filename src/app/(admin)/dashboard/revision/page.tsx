import type { Metadata } from "next";
import ColaRevision from "@/components/obrix/admin/ColaRevision";

export const metadata: Metadata = { title: "Cola de revisión | Obrix" };

export default function Page() {
  return <ColaRevision />;
}
