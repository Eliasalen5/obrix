import { jsonError, prismaErrorResponse } from "@/lib/api/http";
import { categoriaService } from "@/lib/services/catalogo.service";

export async function GET() {
  try {
    const categorias = await categoriaService.list();
    return Response.json({ data: categorias });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}