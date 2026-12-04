import { getSqlite } from "@/db";
import { getRequestId } from "@/lib/problem-details";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<Response> {
  const requestId = getRequestId(req);
  const start = performance.now();
  let dbReady = 0;
  let binsTotal = 0;
  let requestsTotal = 0;

  try {
    const row = getSqlite()
      .prepare(
        "SELECT (SELECT COUNT(*) FROM bins) AS b, (SELECT COUNT(*) FROM captured_requests) AS r",
      )
      .get() as { b?: number; r?: number } | undefined;
    dbReady = 1;
    binsTotal = Number(row?.b ?? 0);
    requestsTotal = Number(row?.r ?? 0);
  } catch {
    dbReady = 0;
  }

  const dbPingMs = Number((performance.now() - start).toFixed(2));
  const mem = process.memoryUsage();
  const lines = [
    "# HELP tracelab_db_ready SQLite readiness status (1 = ready, 0 = down)",
    "# TYPE tracelab_db_ready gauge",
    `tracelab_db_ready ${dbReady}`,
    "# HELP tracelab_db_ping_ms SQLite probe latency in milliseconds",
    "# TYPE tracelab_db_ping_ms gauge",
    `tracelab_db_ping_ms ${dbPingMs}`,
    "# HELP tracelab_bins_total Total active webhook bins",
    "# TYPE tracelab_bins_total gauge",
    `tracelab_bins_total ${binsTotal}`,
    "# HELP tracelab_captured_requests_total Total captured webhook requests",
    "# TYPE tracelab_captured_requests_total gauge",
    `tracelab_captured_requests_total ${requestsTotal}`,
    "# HELP process_uptime_seconds Process uptime in seconds",
    "# TYPE process_uptime_seconds gauge",
    `process_uptime_seconds ${Math.round(process.uptime())}`,
    "# HELP process_resident_memory_bytes Resident set size in bytes",
    "# TYPE process_resident_memory_bytes gauge",
    `process_resident_memory_bytes ${mem.rss}`,
    "",
  ];

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
      "Cache-Control": "no-store",
      "x-request-id": requestId,
    },
  });
}
