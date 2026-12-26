/**
 * Genesis can be told to load only plugins whose module hash is on its allowlist
 * (plugins/.runtime/plugin-trust.json), and Speck ships with that switched on. Speck OS adds its own
 * plugin to a Speck slot, so it also has to list it, or Genesis refuses it and the agent has no
 * tools to manage the machine. Only that plugin's entry changes: the allowlist stays on.
 *
 *   plugin-trust.mjs <slot dir> <plugin id>
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const missing = (error) => { if (error.code === "ENOENT") return null; throw error; };

/** Returns true if the slot's allowlist now names exactly this build of the plugin. */
export async function trustPlugin(slot, id) {
  const file = path.join(slot, "plugins", ".runtime", "plugin-trust.json");
  const raw = await fs.readFile(file, "utf8").catch(missing);
  if (raw === null) return false;   // no policy: Genesis loads every plugin
  const policy = JSON.parse(raw);
  if (policy.mode !== "allowlist") return false;
  const module = await fs.readFile(path.join(slot, "plugins", id, `${id}-plugin.js`)).catch(missing);
  if (module === null) return false;
  // Replaces an older build's hash, so only the installed one is trusted.
  policy.allowlist = { ...policy.allowlist, [id]: { hashes: [crypto.createHash("sha256").update(module).digest("hex")] } };
  await fs.writeFile(file, `${JSON.stringify(policy, null, 2)}\n`);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [slot, id] = process.argv.slice(2);
  if (!slot || !id) { console.error("usage: plugin-trust.mjs <slot dir> <plugin id>"); process.exit(2); }
  await trustPlugin(slot, id);
}
