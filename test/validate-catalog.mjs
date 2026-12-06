import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(readFileSync(join(root, "schema/catalog.schema.json"), "utf8"));
const catalog = JSON.parse(readFileSync(join(root, "data/catalog.json"), "utf8"));

const errors = [];

function fail(path, message) {
  errors.push(`${path}: ${message}`);
}

function typeOf(value) {
  if (value === null) {
    return "null";
  }
  if (Array.isArray(value)) {
    return "array";
  }
  return typeof value;
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function deref(schemaNode, rootSchema) {
  if (schemaNode && typeof schemaNode === "object" && schemaNode.$ref) {
    const ref = schemaNode.$ref;
    if (!ref.startsWith("#/")) {
      throw new Error(`Only local $ref is supported, got ${ref}`);
    }
    let node = rootSchema;
    for (const part of ref.slice(2).split("/").map(decodeURIComponent)) {
      node = node?.[part];
    }
    if (!node) {
      throw new Error(`Unresolved $ref ${ref}`);
    }
    return deref(node, rootSchema);
  }
  return schemaNode;
}

const ALLOWED = new Set([
  "$schema",
  "$id",
  "$defs",
  "$ref",
  "$comment",
  "title",
  "description",
  "type",
  "const",
  "enum",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "minItems",
  "maxItems",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "pattern",
  "uniqueItems",
]);

function validate(instance, schemaNode, path) {
  const node = deref(schemaNode, schema);
  for (const key of Object.keys(node)) {
    if (!ALLOWED.has(key)) {
      fail(path, `schema uses unsupported keyword ${key}`);
    }
  }
  if (Object.prototype.hasOwnProperty.call(node, "const") && !same(instance, node.const)) {
    fail(path, `expected const ${JSON.stringify(node.const)}`);
  }
  if (node.enum && !node.enum.some((item) => same(item, instance))) {
    fail(path, `expected one of ${node.enum.join(", ")}`);
  }
  if (node.type) {
    const actual = typeOf(instance);
    const types = Array.isArray(node.type) ? node.type : [node.type];
    const ok = types.some((expected) => {
      if (expected === "integer") {
        return typeof instance === "number" && Number.isInteger(instance);
      }
      return actual === expected;
    });
    if (!ok) {
      fail(path, `expected ${types.join("|")}, got ${actual}`);
      return;
    }
  }
  if (typeof instance === "string") {
    if (typeof node.minLength === "number" && instance.length < node.minLength) {
      fail(path, `shorter than ${node.minLength}`);
    }
    if (typeof node.maxLength === "number" && instance.length > node.maxLength) {
      fail(path, `longer than ${node.maxLength}`);
    }
    if (node.pattern && !new RegExp(node.pattern).test(instance)) {
      fail(path, `does not match ${node.pattern}`);
    }
  }
  if (typeof instance === "number") {
    if (typeof node.minimum === "number" && instance < node.minimum) {
      fail(path, `below minimum ${node.minimum}`);
    }
    if (typeof node.maximum === "number" && instance > node.maximum) {
      fail(path, `above maximum ${node.maximum}`);
    }
  }
  if (Array.isArray(instance)) {
    if (typeof node.minItems === "number" && instance.length < node.minItems) {
      fail(path, `fewer than ${node.minItems} items`);
    }
    if (typeof node.maxItems === "number" && instance.length > node.maxItems) {
      fail(path, `more than ${node.maxItems} items`);
    }
    if (node.uniqueItems) {
      const seen = new Set(instance.map((item) => JSON.stringify(item)));
      if (seen.size !== instance.length) {
        fail(path, "duplicate items");
      }
    }
    if (node.items) {
      instance.forEach((item, index) => validate(item, node.items, `${path}/${index}`));
    }
  }
  if (instance && typeOf(instance) === "object") {
    const properties = node.properties ?? {};
    for (const key of node.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(instance, key)) {
        fail(path, `missing required property ${key}`);
      }
    }
    if (node.additionalProperties === false) {
      for (const key of Object.keys(instance)) {
        if (!Object.prototype.hasOwnProperty.call(properties, key)) {
          fail(`${path}/${key}`, "additional property");
        }
      }
    } else if (node.additionalProperties && node.additionalProperties !== true) {
      fail(path, "schema additionalProperties must be boolean in this checker");
    }
    for (const [key, child] of Object.entries(properties)) {
      if (Object.prototype.hasOwnProperty.call(instance, key)) {
        validate(instance[key], child, `${path}/${key}`);
      }
    }
  }
}

function uniqueIds(list, label) {
  const seen = new Set();
  for (const item of list) {
    if (seen.has(item.id)) {
      fail(`/${label}`, `duplicate id ${item.id}`);
    }
    seen.add(item.id);
  }
  return seen;
}

function claimUrls(claim, path) {
  if (claim.needs_check === true && claim.sources.length === 0) {
    fail(path, "needs_check claim has no source");
  }
  return claim.sources;
}

validate(catalog, schema, "");

const osIds = uniqueIds(catalog.operating_systems, "operating_systems");
const portIds = uniqueIds(catalog.ports, "ports");
uniqueIds(catalog.methods, "methods");
uniqueIds(catalog.machines, "machines");

function knownId(set, id, path) {
  if (!set.has(id)) {
    fail(path, `unknown id ${id}`);
  }
}

for (const method of catalog.methods) {
  const base = `/methods/${method.id}`;
  const cited = new Set();
  const collect = (claim, path) => {
    for (const url of claimUrls(claim, path)) {
      cited.add(url);
    }
  };
  collect(method.summary, `${base}/summary`);
  collect(method.preference_reason, `${base}/preference_reason`);
  method.parts.forEach((part, index) => collect(part.claim, `${base}/parts/${index}`));
  method.steps.forEach((step, index) => collect(step, `${base}/steps/${index}`));
  method.pitfalls.forEach((pitfall, index) => collect(pitfall, `${base}/pitfalls/${index}`));
  for (const url of cited) {
    if (!method.sources.includes(url)) {
      fail(`${base}/sources`, `missing claim URL ${url}`);
    }
  }
  for (const id of method.requirements.operating_systems) {
    knownId(osIds, id, `${base}/requirements/operating_systems`);
  }
  for (const id of [...method.requirements.ports_all, ...method.requirements.ports_any]) {
    knownId(portIds, id, `${base}/requirements/ports`);
  }
  const hosts = catalog.machines.filter((machine) => {
    const os = method.requirements.operating_systems.some((id) =>
      machine.operating_systems.includes(id),
    );
    const all = method.requirements.ports_all.every((id) => machine.ports.includes(id));
    const any =
      method.requirements.ports_any.length === 0 ||
      method.requirements.ports_any.some((id) => machine.ports.includes(id));
    return os && all && any;
  });
  if (hosts.length === 0) {
    fail(base, "no machine can satisfy this method");
  }
}

for (const machine of catalog.machines) {
  const base = `/machines/${machine.id}`;
  for (const id of machine.operating_systems) {
    knownId(osIds, id, `${base}/operating_systems`);
  }
  for (const id of machine.ports) {
    knownId(portIds, id, `${base}/ports`);
  }
  const limitIds = new Set();
  for (const limit of machine.storage_limits) {
    if (limitIds.has(limit.id)) {
      fail(`${base}/storage_limits`, `duplicate id ${limit.id}`);
    }
    limitIds.add(limit.id);
    claimUrls(limit.claim, `${base}/storage_limits/${limit.id}`);
  }
  claimUrls(machine.summary, `${base}/summary`);
}

const html = readFileSync(join(root, "index.html"), "utf8");
const css = readFileSync(join(root, "css/styles.css"), "utf8");
const js = readFileSync(join(root, "js/app.js"), "utf8");
if (/<(script|link)\b[^>]+(?:src|href)=["']https?:/i.test(html)) {
  fail("index.html", "script and stylesheet links must stay local");
}
if (/url\(\s*["']?https?:|@import/i.test(css)) {
  fail("css/styles.css", "stylesheets must not load remote assets");
}
if (/\bimport\s*\(|\bimport\s+["']|from\s+["']https?:|unpkg|cdnjs|googleapis|jsdelivr/i.test(js)) {
  fail("js/app.js", "page script must not import remote code");
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error);
  }
  console.error(`${errors.length} error(s)`);
  process.exit(1);
}

let claims = 0;
let needsCheck = 0;
const walk = (value) => {
  if (!value || typeof value !== "object") {
    return;
  }
  if (typeof value.text === "string" && Array.isArray(value.sources)) {
    claims += 1;
    if (value.needs_check === true) {
      needsCheck += 1;
    }
  }
  for (const child of Object.values(value)) {
    walk(child);
  }
};
walk(catalog);

console.log(
  `catalog ok: ${catalog.machines.length} machine(s), ${catalog.methods.length} method(s), ${claims} claim(s), ${needsCheck} needs_check`,
);
