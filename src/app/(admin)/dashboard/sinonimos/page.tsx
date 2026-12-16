import type { Metadata } from "next";
import SinonimosMarcas from "@/components/obrix/admin/SinonimosMarcas";

export const metadata: Metadata = { title: "Sinónimos y marcas | Obrix" };

export default function Page() {
  return <SinonimosMarcas />;
}
