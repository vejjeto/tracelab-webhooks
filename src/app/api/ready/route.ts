import { getSqlite } from "@/db";
import {
  getRequestId,
  jsonWithRequestId,
  problemResponse,
} from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const requestId = getRequestId(req);
  const start = performance.now();
  try {
    getSqlite().prepare("SELECT 1 AS ok").get();
    return jsonWithRequestId(
      {
        ready: true,
        service: "tracelab-webhooks",
        dbLatencyMs: Number((performance.now() - start).toFixed(2)),
        timestamp: new Date().toISOString(),
      },
      { requestId },
    );
  } catch {
    return problemResponse({
      status: 503,
      title: "Not Ready",
      detail: "SQLite readiness probe failed",
      instance: "/api/ready",
      requestId,
    });
  }
}
