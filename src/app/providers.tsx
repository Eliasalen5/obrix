"use client";

import { SessionProvider } from "next-auth/react";
import AntdProvider from "@/components/providers/AntdProvider";
import { ComparadorProvider } from "@/components/obrix/ComparadorProvider";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AntdProvider>
        <ComparadorProvider>{children}</ComparadorProvider>
      </AntdProvider>
    </SessionProvider>
  );
}
