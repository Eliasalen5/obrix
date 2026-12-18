"use client";

/** Mensaje de la recomendación. Al abrir un proyecto guardado la lectura empieza acá; la conversación queda arriba. */
export default function MensajeFinal({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="m ia"
      ref={(el) => {
        if (el?.parentElement) el.parentElement.scrollTop = el.offsetTop - 12;
      }}
    >
      {children}
    </div>
  );
}
