-- CreateTable
CREATE TABLE "proyectos" (
    "id" TEXT NOT NULL,
    "usuario_id" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "locales" TEXT NOT NULL,
    "turnos" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "proyectos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "proyectos_usuario_id_updated_at_idx" ON "proyectos"("usuario_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "proyectos_usuario_id_clave_key" ON "proyectos"("usuario_id", "clave");

-- AddForeignKey
ALTER TABLE "proyectos" ADD CONSTRAINT "proyectos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

