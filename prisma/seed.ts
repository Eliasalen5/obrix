import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? "obrix1234";

// Solo usuarios demo para probar el login con cada rol.
const USUARIOS_DEMO = [
  { email: "admin@obrix.local", nombre: "Admin Obrix", rol: "ADMIN" },
  { email: "cliente@obrix.local", nombre: "Cliente Demo", rol: "CLIENTE" },
  { email: "comercio@obrix.local", nombre: "Comercio Demo", rol: "COMERCIO" },
] as const;

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  for (const u of USUARIOS_DEMO) {
    await prisma.usuario.upsert({
      where: { email: u.email },
      create: { ...u, passwordHash },
      update: { nombre: u.nombre, rol: u.rol, passwordHash },
    });
  }

  console.log(`Seed OK: ${USUARIOS_DEMO.length} usuarios demo`);
  console.log(
    `Login demo (password: ${DEMO_PASSWORD}): ${USUARIOS_DEMO.map((u) => u.email).join(" | ")}`,
  );
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
