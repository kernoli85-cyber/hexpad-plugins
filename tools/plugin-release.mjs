#!/usr/bin/env node
// Per-plugin release helper for hexpad-plugins.
//   node tools/plugin-release.mjs check            validate every manifest + changelog
//   node tools/plugin-release.mjs bump <id> <major|minor|patch> "note"
//   node tools/plugin-release.mjs pack <id>        build dist/<id>-v<version>.hexpad-plugin
//   node tools/plugin-release.mjs tag <id>         create git tag <id>-v<version>
//   node tools/plugin-release.mjs tag-all          tag every plugin whose version is untagged
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEMVER = /^\d+\.\d+\.\d+$/;
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const writeJson = (p, o) => fs.writeFileSync(p, JSON.stringify(o, null, 2) + "\n");
const catalogPath = path.join(root, "catalog.json");
const catalog = readJson(catalogPath);
const dirOf = (id) => path.join(root, id);
const manifest = (id) => readJson(path.join(dirOf(id), "manifest.json"));
const tagOf = (m) => m.id + "-v" + m.version;
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8" }).trim();

function check(id) {
  const m = manifest(id);
  const errs = [];
  if (m.id !== id) errs.push("id does not match folder");
  if (!SEMVER.test(m.version)) errs.push("version is not semver");
  const log = path.join(dirOf(id), "CHANGELOG.md");
  if (!fs.existsSync(log) || !fs.readFileSync(log, "utf8").includes("## " + m.version)) errs.push("CHANGELOG.md lacks ## " + m.version);
  const c = catalog.find((x) => x.id === id);
  if (c && c.version !== m.version) errs.push("catalog.json version differs");
  return errs;
}

function bump(id, kind, note) {
  const m = manifest(id);
  let [a, b, c] = m.version.split(".").map(Number);
  if (kind === "major") [a, b, c] = [a + 1, 0, 0];
  else if (kind === "minor") [b, c] = [b + 1, 0];
  else if (kind === "patch") c++;
  else throw new Error("kind must be major, minor or patch");
  m.version = [a, b, c].join(".");
  writeJson(path.join(dirOf(id), "manifest.json"), m);
  const e = catalog.find((x) => x.id === id);
  if (e) { e.version = m.version; writeJson(catalogPath, catalog); }
  const lp = path.join(dirOf(id), "CHANGELOG.md");
  const old = fs.existsSync(lp) ? fs.readFileSync(lp, "utf8") : "# " + m.name + " Changelog\n";
  const [head, ...rest] = old.split(/\r?\n/);
  const entry = "## " + m.version + " - " + new Date().toISOString().slice(0, 10) + "\n\n- " + (note || "Update") + "\n";
  fs.writeFileSync(lp, head + "\n\n" + entry + rest.join("\n"));
  console.log(tagOf(m));
}

function pack(id) {
  const errs = check(id);
  if (errs.length) throw new Error(id + ": " + errs.join(", "));
  const m = manifest(id);
  const d = dirOf(id);
  const bundle = { manifest: m, code: fs.readFileSync(path.join(d, m.entry), "utf8"), assets: {} };
  for (const f of fs.readdirSync(d)) {
    if (f === "manifest.json" || f === m.entry) continue;
    if (/\.(json|md|mjs|js|css)$/.test(f)) bundle.assets[f] = fs.readFileSync(path.join(d, f), "utf8");
  }
  if (m.helper && fs.existsSync(path.join(d, m.helper))) bundle.helper_base64 = fs.readFileSync(path.join(d, m.helper)).toString("base64");
  fs.mkdirSync(path.join(root, "dist"), { recursive: true });
  const out = path.join(root, "dist", tagOf(m) + ".hexpad-plugin");
  fs.writeFileSync(out, JSON.stringify(bundle));
  console.log(out);
}

function tag(id) {
  const errs = check(id);
  if (errs.length) throw new Error(id + ": " + errs.join(", "));
  const t = tagOf(manifest(id));
  if (git("tag", "-l", t)) { console.log("exists " + t); return; }
  git("tag", "-a", t, "-m", manifest(id).name + " " + manifest(id).version);
  console.log("tagged " + t);
}

const [cmd, id, kind, note] = process.argv.slice(2);
if (cmd === "check") {
  let bad = 0;
  for (const c of catalog) { const e = check(c.id); if (e.length) { bad++; console.error(c.id + ": " + e.join(", ")); } else console.log("ok " + tagOf(manifest(c.id))); }
  process.exit(bad ? 1 : 0);
} else if (cmd === "bump") bump(id, kind, note);
else if (cmd === "pack") pack(id);
else if (cmd === "tag") tag(id);
else if (cmd === "tag-all") catalog.forEach((c) => tag(c.id));
else { console.log("usage: plugin-release.mjs check | bump <id> <major|minor|patch> <note> | pack <id> | tag <id> | tag-all"); process.exit(1); }
