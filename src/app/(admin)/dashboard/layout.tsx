import PaginaObrix from "@/components/obrix/PaginaObrix";
import NavegacionAdmin from "@/components/obrix/admin/NavegacionAdmin";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <PaginaObrix>
      <NavegacionAdmin />
      {children}
    </PaginaObrix>
  );
}
