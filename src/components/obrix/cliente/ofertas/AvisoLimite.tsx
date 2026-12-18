export default function AvisoLimite() {
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-12 text-center">
      <p className="text-lg font-semibold text-obrix-black">Demasiadas consultas seguidas</p>
      <p className="mt-1 text-sm text-neutral-600">Esperá un momento y volvé a cargar la página.</p>
    </div>
  );
}
