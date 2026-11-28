"use client";

import { usePathname } from "next/navigation";
import NavBar from "./NavBar";
import Footer from "@/components/layout/Footer";
import { ocultarChromePublico } from "@/lib/ui/chrome";

function useOcultarChromePublico(): boolean {
  return ocultarChromePublico(usePathname());
}

export function PublicNavBar() {
  return useOcultarChromePublico() ? null : <NavBar />;
}

export function PublicFooter() {
  return useOcultarChromePublico() ? null : <Footer />;
}
