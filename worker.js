import { DurableObject } from "cloudflare:workers";

const BOT_UA = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|go-http|java\/|httpclient|facebookexternalhit|embedly/i;

const fmt = new Intl.NumberFormat("en-IN");

function istMonth(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" })
    .format(date);
}

export class VisitCounter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS visits (month TEXT PRIMARY KEY, count INTEGER NOT NULL)");
  }

  hit(month, count) {
    const sql = this.ctx.storage.sql;
    if (count) {
      sql.exec(
        "INSERT INTO visits (month, count) VALUES (?, 1) ON CONFLICT(month) DO UPDATE SET count = count + 1",
        month,
      );
    }
    const row = sql.exec(
      "SELECT COALESCE(SUM(count), 0) AS total, COALESCE(SUM(CASE WHEN month = ? THEN count END), 0) AS month FROM visits",
      month,
    ).one();
    return { month: row.month, total: row.total };
  }
}

function isRealVisit(request) {
  if (request.method !== "GET") return false;
  if (BOT_UA.test(request.headers.get("user-agent") || "")) return false;
  if (request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch")) return false;
  // Same-site navigation back to home (e.g. from a case study) is the same visitor.
  const ref = request.headers.get("referer");
  if (ref && new URL(ref).hostname.endsWith("sumanthmalipeddi.com")) return false;
  return true;
}

export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    if (!res.headers.get("content-type")?.includes("text/html")) return res;

    let stats;
    try {
      const stub = env.VISITS.get(env.VISITS.idFromName("home"));
      stats = await stub.hit(istMonth(), isRealVisit(request));
    } catch {
      return res;
    }

    const out = new HTMLRewriter()
      .on("[data-visits-month]", { element: (el) => el.setInnerContent(fmt.format(stats.month)) })
      .on("[data-visits-total]", { element: (el) => el.setInnerContent(fmt.format(stats.total)) })
      .on("[data-visits]", { element: (el) => el.removeAttribute("hidden") })
      .transform(res);

    const headers = new Headers(out.headers);
    headers.set("cache-control", "no-store");
    return new Response(out.body, { status: out.status, headers });
  },
};
