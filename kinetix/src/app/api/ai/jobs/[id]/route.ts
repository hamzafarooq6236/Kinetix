import { getAiJob } from "@/server/ai-service";
import { aiErrorResponse, aiJsonResponse } from "@/server/ai/http";
import { requireSession } from "@/server/auth-service";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const active = await requireSession(request.headers);
    const { id } = await context.params;
    return aiJsonResponse({ job: await getAiJob(active.account.id, id) });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
