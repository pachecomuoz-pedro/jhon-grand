#!/usr/bin/env node
// Verifica las reglas de ARCHITECTURE.md: app → features → shared, y las features solo se importan en cadena.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = new URL("../src", import.meta.url).pathname;
const BASE_ALLOWED = { auth: [], cart: ["auth"], addresses: ["auth"], notifications: ["auth"] };
const ORDERS = ["auth", "cart", "addresses", "notifications"];
const TOP = [...ORDERS, "orders"];
const ALLOWED = {
  ...BASE_ALLOWED,
  orders: ORDERS,
  checkout: TOP,
  account: TOP,
  payments: ["auth", "orders"],
  admin: [...TOP, "payments"],
  catalog: ["cart"], // el botón «Agregar al carrito»
  landing: ["auth"], // avisos internos solo para el personal con sesión
  "store-shell": ["auth", "cart", "catalog", "notifications"], // header y footer unen varias piezas
};

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(ts|tsx)$/.test(name)) yield p;
  }
}

const problems = [];
for (const file of files(SRC)) {
  const rel = relative(SRC, file);
  const [zone, feature] = rel.split("/");
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(/(?:from|import)\s+["']@\/(app|features|shared)\/?([\w-]*)/g)) {
    const [, target, targetFeature] = m;
    if (zone === "shared" && target !== "shared") problems.push(`${rel}: shared no puede importar de ${target}`);
    if (zone === "features") {
      if (target === "app") problems.push(`${rel}: features no importa de app`);
      if (target === "features" && targetFeature !== feature && !(ALLOWED[feature] ?? []).includes(targetFeature)) {
        problems.push(`${rel}: la feature «${feature}» no puede importar de «${targetFeature}»`);
      }
    }
  }
}

if (problems.length) {
  console.error("Violaciones de arquitectura:\n" + problems.map((p) => " - " + p).join("\n"));
  process.exit(1);
}
console.log("Arquitectura OK");
