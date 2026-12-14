// Upload to any S3-compatible storage (AWS, R2, MinIO, B2…) with a hand-written Signature V4.
import crypto from "node:crypto";

const hash = (d: string | Uint8Array) => crypto.createHash("sha256").update(d).digest("hex");
const hmac = (k: string | Buffer, d: string) => crypto.createHmac("sha256", k).update(d).digest();

/** Authorization header value for a request; `headers` must include host, x-amz-date and x-amz-content-sha256. */
export function sign(method: string, pathName: string, headers: Record<string, string>, accessKey: string, secretKey: string, region: string) {
  const names = Object.keys(headers).map((k) => k.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const signed = names.join(";");
  const canonical = [method, pathName, "", ...names.map((n) => `${n}:${lower[n]}`), "", signed, lower["x-amz-content-sha256"]].join("\n");
  const date = lower["x-amz-date"].slice(0, 8), scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ["AWS4-HMAC-SHA256", lower["x-amz-date"], scope, hash(canonical)].join("\n");
  const key = hmac(hmac(hmac(hmac("AWS4" + secretKey, date), region), "s3"), "aws4_request");
  return `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope},SignedHeaders=${signed},Signature=${crypto.createHmac("sha256", key).update(toSign).digest("hex")}`;
}

export const s3Config = () => {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_BUCKET || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) return null;
  return { endpoint: S3_ENDPOINT.replace(/\/$/, ""), bucket: S3_BUCKET, key: S3_ACCESS_KEY_ID, secret: S3_SECRET_ACCESS_KEY, region: process.env.S3_REGION || "us-east-1", prefix: process.env.S3_PREFIX || "" };
};

export async function s3Put(name: string, data: Uint8Array) {
  const c = s3Config();
  if (!c) throw new Error("S3 backup is not configured");
  const url = new URL(`${c.endpoint}/${c.bucket}/${(c.prefix + name).split("/").map(encodeURIComponent).join("/")}`);
  const headers: Record<string, string> = { host: url.host, "x-amz-date": new Date().toISOString().replace(/[-:]|\.\d{3}/g, ""), "x-amz-content-sha256": hash(data) };
  const authorization = sign("PUT", url.pathname, headers, c.key, c.secret, c.region);
  const { host: _host, ...sent } = headers; // fetch sets the Host header itself
  const r = await fetch(url, { method: "PUT", headers: { ...sent, authorization }, body: new Uint8Array(data), signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`S3 HTTP ${r.status}`);
}
