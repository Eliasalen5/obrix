"use client";

import Image from "next/image";
import Consola from "@/components/obrix/consola/Consola";

export default function HeroAsistente() {
  return (
    // El fondo mide siempre lo mismo: la caja del chat es otra capa y, al expandirse, sobresale por abajo
    // y empuja lo que sigue (ver "Portada" en consola.css).
    <section className="portada relative isolate text-obrix-white">
      <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden bg-obrix-black">
        <Image
          src="/fondohero.png"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-black/65 sm:bg-gradient-to-r sm:from-black/85 sm:via-black/60 sm:to-black/20" />
      </div>
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="inline-flex items-center gap-2 rounded-full bg-obrix-gray px-3 py-1 text-xs font-semibold uppercase tracking-wide text-obrix-black">
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full bg-obrix-orange"
            />
            Asistente inteligente Obrix
          </p>
          <h1 className="mt-5 text-4xl font-bold leading-[1.05] tracking-tight text-obrix-white sm:text-6xl">
            Todo para{" "}
            <span className="text-obrix-orange">
              construir, remodelar o reparar.
            </span>
          </h1>
          <p className="mt-5 text-lg text-neutral-200">
            Contá tu proyecto, cuantos más detalles des, mejor te resuelve
            Obrix.
          </p>
          <div id="asistente" className="mt-8 text-left">
            <div className="lugar">
              <div className="caja rounded-2xl border border-neutral-200 bg-obrix-white shadow-[0_24px_70px_-40px_rgba(23,23,23,0.45)] ring-1 ring-black/5">
                <Consola />
              </div>
            </div>
            <p className="ayuda mt-3 text-center text-sm text-white">
              Detallá medidas, cantidad y tipo de ambiente: la IA arma la lista de materiales y compara precios.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
