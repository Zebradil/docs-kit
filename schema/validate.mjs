#!/usr/bin/env node
// Validates site.yaml files against the content contract.
// Usage: node schema/validate.mjs <site.yaml>...
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import { parse } from 'yaml';

const schema = JSON.parse(readFileSync(new URL('./site.schema.json', import.meta.url), 'utf8'));
const check = new Ajv2020({ allErrors: true }).compile(schema);

/** Returns a list of human-readable errors; empty when the site config is valid. */
export function validateSite(site) {
  if (check(site)) return [...cascadeErrors(site.cascade), ...treeErrors(site.tree)];
  // A failed anyOf also reports each branch's error; together they read as one line.
  const branchesOf = (e) =>
    check.errors.filter((b) => b.instancePath === e.instancePath && b.schemaPath.startsWith(`${e.schemaPath}/`));
  const branches = new Set(check.errors.filter((e) => e.keyword === 'anyOf').flatMap(branchesOf));
  return check.errors
    .filter((e) => !branches.has(e))
    .map((e) => {
      const what = e.keyword === 'anyOf' ? branchesOf(e).map(message).join(', or ') : message(e);
      return `${e.instancePath || '(root)'} ${what}`;
    });
}

function message(e) {
  if (e.keyword === 'enum') return `must be one of: ${e.params.allowedValues.join(', ')}`;
  if (e.keyword === 'additionalProperties') return `has unknown field '${e.params.additionalProperty}'`;
  return e.message;
}

/** Scenario states must name backends the cascade's tiers declare, each declared once. */
function cascadeErrors(cascade) {
  if (!cascade) return [];
  const ids = cascade.tiers.flatMap((t) => t.backends.map((b) => b.id));
  const errors = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map((id) => `/cascade/tiers declares backend '${id}' more than once`);
  cascade.scenarios.forEach((s, i) => {
    for (const id of Object.keys(s.states)) {
      if (!ids.includes(id)) errors.push(`/cascade/scenarios/${i}/states names unknown backend '${id}'`);
    }
  });
  return errors;
}

/** A tree needs at least one node with an `id`, since each one is a tab, and the ids must be unique. */
function treeErrors(tree) {
  if (!tree) return [];
  const ids = [];
  const walk = (node) => {
    if (node.id) ids.push(node.id);
    node.children?.forEach(walk);
  };
  walk(tree.root);
  if (!ids.length) return ['/tree has no node with an id'];
  return [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map((id) => `/tree declares id '${id}' more than once`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('usage: validate.mjs <site.yaml>...');
    process.exit(2);
  }
  let failed = false;
  for (const file of files) {
    const errors = validateSite(parse(readFileSync(file, 'utf8')));
    for (const err of errors) console.error(`${file}: ${err}`);
    if (errors.length) failed = true;
    else console.log(`${file}: ok`);
  }
  process.exit(failed ? 1 : 0);
}
