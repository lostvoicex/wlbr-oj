import pg from "pg";
const env = globalThis.process.env;
const url = env.PGDATABASE_URL || "";
const u = new URL(url);
const cfg = {
  host: u.hostname, port: Number(u.port || 5432), database: decodeURIComponent(u.pathname.replace(/^\//, "")),
  user: decodeURIComponent(u.username), password: u.password ? decodeURIComponent(u.password) : undefined,
  ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 8000,
};
const pool = new pg.Pool(cfg);
const colQ = async (table) => {
  const r = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1`, [table]);
  return r.rows.map((x) => x.column_name);
};
const qcols = await colQ("questions");
const acols = await colQ("assignments");
const icols = await colQ("assignment_items");
const needQ = ["exam_ref","exam_sys","exam_level"];
const needA = ["title","deadline","ended","created_at"];
const needI = ["seq"];
const okQ = needQ.every((c) => qcols.includes(c));
const okA = needA.every((c) => acols.includes(c));
const okI = needI.every((c) => icols.includes(c));
console.log("questions has exam_ref/exam_sys/exam_level:", okQ, qcols.filter(c=>needQ.includes(c)));
console.log("assignments has title/deadline/ended/created_at:", okA, acols.filter(c=>needA.includes(c)));
console.log("assignment_items has seq:", okI, icols.filter(c=>needI.includes(c)));
await pool.end();
process.exit(okQ && okA && okI ? 0 : 1);