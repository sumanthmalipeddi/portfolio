import { DurableObject } from "cloudflare:workers";

const BOT_UA = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|curl|wget|python|go-http|java\/|httpclient|facebookexternalhit|embedly/i;

const fmt = new Intl.NumberFormat("en-IN");

// Cloudflare zone analytics page views from launch (2026-09-23) through 2026-12-08 UTC.
// Live counting in the Durable Object starts 2026-12-09.
const BASELINE = { total: 8701, months: { "2026-12": 613 } };

function istDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(date);
}

export class VisitCounter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS visits (month TEXT PRIMARY KEY, count INTEGER NOT NULL)");
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS days (day TEXT PRIMARY KEY, count INTEGER NOT NULL)");
  }

  hit(day, count) {
    const sql = this.ctx.storage.sql;
    const month = day.slice(0, 7);
    if (count) {
      sql.exec(
        "INSERT INTO visits (month, count) VALUES (?, 1) ON CONFLICT(month) DO UPDATE SET count = count + 1",
        month,
      );
      sql.exec("INSERT INTO days (day, count) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET count = count + 1", day);
    }
    const today = sql.exec("SELECT COALESCE(SUM(count), 0) AS n FROM days WHERE day = ?", day).one().n;
    const row = sql.exec(
      "SELECT COALESCE(SUM(count), 0) AS total, COALESCE(SUM(CASE WHEN month = ? THEN count END), 0) AS month FROM visits",
      month,
    ).one();
    return { month: row.month, total: row.total, today };
  }
}

function isRealVisit(request) {
  if (request.method !== "GET") return false;
  if (BOT_UA.test(request.headers.get("user-agent") || "")) return false;
  if (request.headers.get("purpose") === "prefetch" || request.headers.get("sec-purpose")?.includes("prefetch")) return false;
  return true;
}

export default {
  async fetch(request, env) {
    const res = await env.ASSETS.fetch(request);
    if (res.status !== 200 || !res.headers.get("content-type")?.includes("text/html")) return res;

    let stats;
    try {
      const day = istDay();
      const stub = env.VISITS.get(env.VISITS.idFromName("home"));
      const live = await stub.hit(day, isRealVisit(request));
      stats = {
        month: live.month + (BASELINE.months[day.slice(0, 7)] || 0),
        total: live.total + BASELINE.total,
        today: live.today,
      };
    } catch {
      return res;
    }

    const out = new HTMLRewriter()
      .on("[data-visits-month]", { element: (el) => el.setInnerContent(fmt.format(stats.month)) })
      .on("[data-visits-total]", { element: (el) => el.setInnerContent(fmt.format(stats.total)) })
      .on("[data-visits-today]", { element: (el) => el.setInnerContent(fmt.format(stats.today)) })
      .on(".vb-today", { element: (el) => { if (!stats.today) el.remove(); } })
      .on("[data-visits]", { element: (el) => el.removeAttribute("hidden") })
      .transform(res);

    const headers = new Headers(out.headers);
    headers.set("cache-control", "no-store");
    return new Response(out.body, { status: out.status, headers });
  },
};
