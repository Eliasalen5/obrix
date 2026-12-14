import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Obrix",
  description: "Obrix: describí tu proyecto, calculá materiales, compará comercios y hacé tu pedido.",
};

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}