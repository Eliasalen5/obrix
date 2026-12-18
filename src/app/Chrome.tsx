"use client";

import { usePathname } from "next/navigation";
import NavBar from "./NavBar";
import Footer from "@/components/layout/Footer";
import { ocultarChromePublico, ocultarPiePublico } from "@/lib/ui/chrome";

export function PublicNavBar() {
  return ocultarChromePublico(usePathname()) ? null : <NavBar />;
}

export function PublicFooter() {
  return ocultarPiePublico(usePathname()) ? null : <Footer />;
}
