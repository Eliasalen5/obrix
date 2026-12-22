import PaginaObrix from "@/components/obrix/PaginaObrix";

export default function PedidosLayout({ children }: { children: React.ReactNode }) {
  return (
    <PaginaObrix>
      <div className="mx-auto max-w-3xl space-y-4">{children}</div>
    </PaginaObrix>
  );
}
