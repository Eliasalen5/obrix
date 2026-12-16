import type { Metadata } from "next";
import Locales from "@/components/obrix/admin/Locales";

export const metadata: Metadata = { title: "Locales | Obrix" };

export default function Page() {
  return <Locales />;
}
