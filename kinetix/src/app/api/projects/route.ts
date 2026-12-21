import { requireSession } from "@/server/auth-service";
import {
  invalidJsonResponse,
  readJsonBody,
  scopingErrorResponse,
  scopingJsonResponse,
} from "@/server/scoping/http";
import { createProject, listOwnedProjects } from "@/server/scoping-service";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const active = await requireSession(request.headers);
    const projects = await listOwnedProjects(active.account.id);
    return scopingJsonResponse({ projects }, 200);
  } catch (error) {
    return scopingErrorResponse(error);
  }
}

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (body === undefined) return invalidJsonResponse();
  try {
    const active = await requireSession(request.headers);
    const studio = await createProject(active.account.id, body);
    return scopingJsonResponse(studio, 201);
  } catch (error) {
    return scopingErrorResponse(error);
  }
}
