import { describe, it, expect, vi, beforeEach, type Mock } from "vitest";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { ROLES, type Role } from "@/lib/auth/constants";
import { requireAdminSession } from "@/lib/auth/requireAdmin";
import { requireClienteSession } from "@/lib/auth/requireCliente";
import { requireComercioSession } from "@/lib/auth/requireComercio";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
}));

vi.mock("next/headers", () => ({ headers: vi.fn() }));

vi.mock("@/lib/auth/options", () => ({ authOptions: {} }));

const sessionMock = getServerSession as unknown as Mock;
const redirectMock = redirect as unknown as Mock;
const headersMock = headers as unknown as Mock;

function session(role: Role, id = "u1") {
  return { user: { id, role } };
}

beforeEach(() => {
  vi.clearAllMocks();
  redirectMock.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  });
  headersMock.mockResolvedValue(new Headers());
});

describe("requireAdminSession (guard real)", () => {
  it("sin sesión redirige a /ingresar", async () => {
    sessionMock.mockResolvedValue(null);
    await expect(requireAdminSession()).rejects.toThrow("REDIRECT:/ingresar");
  });

  it("con rol no ADMIN redirige a /ingresar", async () => {
    sessionMock.mockResolvedValue(session(ROLES.COMERCIO));
    await expect(requireAdminSession()).rejects.toThrow("REDIRECT:/ingresar");
  });

  it("con rol ADMIN devuelve la sesión", async () => {
    const adminSession = session(ROLES.ADMIN, "adm1");
    sessionMock.mockResolvedValue(adminSession);
    await expect(requireAdminSession()).resolves.toBe(adminSession);
  });
});

describe("requireClienteSession (guard real)", () => {
  it("sin sesión redirige conservando la ruta de cliente", async () => {
    headersMock.mockResolvedValue(
      new Headers({ "x-obrix-pathname": "/cliente/proyecto" }),
    );
    sessionMock.mockResolvedValue(null);
    await expect(requireClienteSession()).rejects.toThrow(
      "REDIRECT:/ingresar?callbackUrl=%2Fcliente%2Fproyecto",
    );
  });

  it("con rol no CLIENTE redirige a /cliente", async () => {
    headersMock.mockResolvedValue(
      new Headers({ "x-obrix-pathname": "/admin/usuarios" }),
    );
    sessionMock.mockResolvedValue(session(ROLES.ADMIN));
    await expect(requireClienteSession()).rejects.toThrow(
      "REDIRECT:/ingresar?callbackUrl=%2Fcliente",
    );
  });

  it("con rol CLIENTE devuelve la sesión", async () => {
    const clienteSession = session(ROLES.CLIENTE);
    sessionMock.mockResolvedValue(clienteSession);
    await expect(requireClienteSession()).resolves.toBe(clienteSession);
  });
});

describe("requireComercioSession (guard real)", () => {
  it("sin sesión redirige a /ingresar", async () => {
    sessionMock.mockResolvedValue(null);
    await expect(requireComercioSession()).rejects.toThrow(
      "REDIRECT:/ingresar",
    );
  });

  it("con rol no COMERCIO redirige a /ingresar", async () => {
    sessionMock.mockResolvedValue(session(ROLES.CLIENTE));
    await expect(requireComercioSession()).rejects.toThrow(
      "REDIRECT:/ingresar",
    );
  });

  it("con rol COMERCIO devuelve la sesión", async () => {
    const comercioSession = session(ROLES.COMERCIO);
    sessionMock.mockResolvedValue(comercioSession);
    await expect(requireComercioSession()).resolves.toBe(comercioSession);
  });
});
