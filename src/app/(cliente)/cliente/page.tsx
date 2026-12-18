import Link from "next/link";

const ACCIONES = [
  {
    href: "/cliente/proyecto",
    titulo: "Proyectos",
    texto: "Contá qué necesitás y recibí dónde comprar. Tus recomendaciones anteriores quedan guardadas ahí.",
  },
  { href: "/cliente/pedidos", titulo: "Mis pedidos", texto: "Lo que le pediste a cada local y la nota que le dejaste." },
];

export default function ClientePanel() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8">
      <h1 className="text-2xl font-semibold">Mi panel</h1>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        Describí tu proyecto, compará comercios y obtené tu cotización.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {ACCIONES.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className="block rounded-xl border border-zinc-200 p-5 transition-colors hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
          >
            <h2 className="font-medium">{a.titulo}</h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{a.texto}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
