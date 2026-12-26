import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { trustPlugin } from "../lib/plugin-trust.mjs";

async function slot(t, policy) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "speck-trust-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, "plugins", ".runtime"), { recursive: true });
  await fs.mkdir(path.join(dir, "plugins", "os-system"));
  await fs.writeFile(path.join(dir, "plugins", "os-system", "os-system-plugin.js"), "export default 1;\n");
  const file = path.join(dir, "plugins", ".runtime", "plugin-trust.json");
  if (policy) await fs.writeFile(file, JSON.stringify(policy));
  return { dir, file, read: async () => JSON.parse(await fs.readFile(file, "utf8")) };
}
const hash = crypto.createHash("sha256").update("export default 1;\n").digest("hex");

test("lists the installed plugin, replacing an older build and leaving the rest alone", async (t) => {
  const s = await slot(t, { mode: "allowlist", allowlist: { airchat: { hashes: ["aa"] }, "os-system": { hashes: ["old"] } } });
  assert.equal(await trustPlugin(s.dir, "os-system"), true);
  assert.deepEqual(await s.read(), { mode: "allowlist", allowlist: { airchat: { hashes: ["aa"] }, "os-system": { hashes: [hash] } } });
});

test("a policy that isn't an allowlist, or no policy at all, is left as it is", async (t) => {
  const permissive = await slot(t, { mode: "permissive", allowlist: {} });
  assert.equal(await trustPlugin(permissive.dir, "os-system"), false);
  assert.deepEqual(await permissive.read(), { mode: "permissive", allowlist: {} });
  const none = await slot(t);
  assert.equal(await trustPlugin(none.dir, "os-system"), false);
  await assert.rejects(fs.access(none.file));
});

test("a plugin that isn't installed is never listed", async (t) => {
  const s = await slot(t, { mode: "allowlist", allowlist: {} });
  assert.equal(await trustPlugin(s.dir, "other"), false);
  assert.deepEqual(await s.read(), { mode: "allowlist", allowlist: {} });
});
