import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { NextRequest } from "next/server";
import { db, apiKeys, isPg } from "@/db";
import { withAuth, json } from "@/lib/api";
import { acceptInvite, createInvite, findInvite } from "@/lib/invites";
import { verifyIdToken } from "@/lib/oidc";
import { sign } from "@/lib/s3";
import { generateApiKey } from "@/lib/utils";

describe("invitations", () => {
  it("work once, keep their role, and can be bound to an address", async () => {
    const token = await createInvite("editor", "New@Example.test");
    await expect(acceptInvite(token, "other@example.test", "test-password")).rejects.toThrow("another email");
    const u = await acceptInvite(token, "new@example.test", "test-password");
    expect(u.role).toBe("editor");
    expect(await findInvite(token)).toBeNull();
    await expect(acceptInvite(token, "again@example.test", "test-password")).rejects.toThrow("expired or invalid");
  });
  it("expire after seven days", async () => {
    const token = await createInvite("admin");
    expect(await findInvite(token, Date.now() + 8 * 86400000)).toBeNull();
  });
});

describe("read-only API keys", () => {
  it("may read, but neither write nor reach admin data", async () => {
    const k = generateApiKey();
    await db.insert(apiKeys).values({ name: "ro", prefix: k.prefix, keyHash: k.hash, scope: "read" });
    const call = async (method: string, admin = false) =>
      (await withAuth(() => json({}), { admin })(new NextRequest("http://x/api/t", { method, headers: { authorization: `Bearer ${k.raw}` } }), { params: Promise.resolve({}) })).status;
    expect([await call("GET"), await call("POST"), await call("GET", true)]).toEqual([200, 403, 403]);
  });
});

describe("single sign-on tokens", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const keys = [{ ...publicKey.export({ format: "jwk" }), kid: "k" }] as (JsonWebKey & { kid: string })[];
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const make = (claims: object, alg = "RS256") => {
    const head = `${b64({ alg, kid: "k" })}.${b64({ iss: "https://id.test", aud: "app", nonce: "n", exp: Date.now() / 1000 + 60, email: "A@x.test", email_verified: true, ...claims })}`;
    return `${head}.${crypto.sign("RSA-SHA256", Buffer.from(head), privateKey).toString("base64url")}`;
  };
  const expected = { issuer: "https://id.test", clientId: "app", nonce: "n" };
  it("accepts a good token only", () => {
    expect(verifyIdToken(make({}), keys, expected)).toBe("a@x.test");
    for (const bad of [{ aud: "other" }, { iss: "https://evil.test" }, { nonce: "z" }, { exp: 1 }, { email_verified: false }]) expect(() => verifyIdToken(make(bad), keys, expected)).toThrow();
    expect(() => verifyIdToken(make({}, "none"), keys, expected)).toThrow("Unsupported");
    const [h, , s] = make({}).split(".");
    expect(() => verifyIdToken(`${h}.${b64({ email: "evil@x.test" })}.${s}`, keys, expected)).toThrow("Invalid signature");
  });
});

describe("S3 signature", () => {
  it("matches the example published by AWS", () => {
    const empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";
    const out = sign("GET", "/test.txt", { host: "examplebucket.s3.amazonaws.com", range: "bytes=0-9", "x-amz-content-sha256": empty, "x-amz-date": "20130524T000000Z" },
      "AKIAIOSFODNN7EXAMPLE", "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", "us-east-1");
    expect(out).toContain("Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  });
});

describe.runIf(isPg)("migration from SQLite", () => {
  it("copies rows with their types and continues the numbering", async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { default: Database } = await import("better-sqlite3");
    const { MIGRATION } = await import("@/db/schema");
    const { pgStatements } = await import("@/db/pg-ddl");
    const { migrate } = await import("../scripts/migrate-to-postgres.mjs" as string);
    const source = new Database(":memory:");
    source.exec(MIGRATION);
    source.exec("INSERT INTO users (id,email,password_hash,created_at) VALUES ('u','a@x.test','h',1)");
    source.exec("CREATE TABLE IF NOT EXISTS x_ignored (a TEXT)");
    const target = new PGlite();
    for (const s of pgStatements()) await target.query(s);
    source.exec("INSERT INTO audit_log (id,ts,actor,action) VALUES (7,1,'a','login')");
    const counts = await migrate(source, target);
    expect([counts.users, counts.audit_log]).toEqual([1, 1]);
    await target.query("INSERT INTO audit_log (ts,actor,action) VALUES (2,'a','logout')");
    expect((await target.query<{ id: number }>("SELECT MAX(id) AS id FROM audit_log")).rows[0].id).toBe(8);
    await expect(migrate(source, target)).rejects.toThrow("already has accounts");
  });
});
