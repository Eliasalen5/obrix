-- Pedidos de compra: un cliente le pide a un local lo que salió de una recomendación.

-- CreateTable
CREATE TABLE "pedidos" (
    "id" SERIAL NOT NULL,
    "cliente_id" TEXT NOT NULL,
    "local_id" INTEGER NOT NULL,
    "proyecto_id" TEXT,
    "huella" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "total" DECIMAL(14,2) NOT NULL,
    "nota" TEXT NOT NULL DEFAULT '',
    "nota_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pedidos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pedidos_cliente_id_created_at_idx" ON "pedidos"("cliente_id", "created_at");

-- CreateIndex
CREATE INDEX "pedidos_local_id_created_at_idx" ON "pedidos"("local_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_proyecto_id_local_id_huella_key" ON "pedidos"("proyecto_id", "local_id", "huella");

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "obrix_locales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_proyecto_id_fkey" FOREIGN KEY ("proyecto_id") REFERENCES "proyectos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
