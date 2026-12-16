"use client";

import { SessionProvider } from "next-auth/react";
import AntdProvider from "@/components/providers/AntdProvider";

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AntdProvider>{children}</AntdProvider>
    </SessionProvider>
  );
}
