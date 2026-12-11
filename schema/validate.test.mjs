import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { validateSite } from './validate.mjs';

const load = (path) => parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('example site.yaml is valid', () => {
  assert.deepEqual(validateSite(load('../examples/site.yaml')), []);
});

test('broken site.yaml reports every problem readably', () => {
  assert.deepEqual(validateSite(load('./testdata/broken.yaml')).sort(), [
    "(root) must have required property 'tagline'",
    '/features must NOT have more than 6 items',
    '/theme must be one of: default, mono, porridge, sieve, vortex, or must match pattern "^\\./src/.+\\.css$"',
  ]);
});

test('build requires path', () => {
  const site = load('../examples/site.yaml');
  delete site.reference.cli.path;
  assert.deepEqual(validateSite(site), ['/reference/cli must have property path when property build is present']);
});

test('logo paths are relative to the docs directory', () => {
  const site = load('../examples/site.yaml');
  site.logo = { light: './src/assets/logo.svg', dark: 'src/assets/logo-dark.svg' };
  assert.deepEqual(validateSite(site), ['/logo/dark must match pattern "^\\./"']);
});

test('flow arrows are forward, back or both', () => {
  const site = load('../examples/site.yaml');
  site.flow = { steps: [{ from: 'a', to: 'b', label: 'c', arrow: 'up' }] };
  assert.deepEqual(validateSite(site), ['/flow/steps/0/arrow must be one of: forward, back, both']);
});

test('cascade scenarios name only declared backends', () => {
  const site = load('../packages/docs-kit/fixture/site.yaml');
  assert.deepEqual(validateSite(site), []);
  site.cascade.tiers[1].backends.push({ id: 'a', name: 'dup' });
  site.cascade.scenarios[0].states.z = { state: 'hit' };
  assert.deepEqual(validateSite(site), [
    "/cascade/tiers declares backend 'a' more than once",
    "/cascade/scenarios/0/states names unknown backend 'z'",
  ]);
});

test('a tree needs a node with an id, and ids are unique', () => {
  const site = load('../examples/site.yaml');
  site.tree = { root: { name: 'envs/', children: [{ name: 'a/' }] } };
  assert.deepEqual(validateSite(site), ['/tree has no node with an id']);
  site.tree.root.children = [{ name: 'a/', id: 'x' }, { name: 'b/', id: 'x' }];
  assert.deepEqual(validateSite(site), ["/tree declares id 'x' more than once"]);
});

test('illustrations are SVG or HTML files relative to the docs directory', () => {
  const site = load('../examples/site.yaml');
  site.art = './src/assets/hero.html';
  assert.deepEqual(validateSite(site), []);
  site.art = 'src/assets/hero.png';
  assert.deepEqual(validateSite(site), ['/art must match pattern "^\\./.+\\.(svg|html)$"']);
});

test('the hero icon is an SVG relative to the docs directory', () => {
  const site = load('../examples/site.yaml');
  site.icon = './src/assets/icon.svg';
  assert.deepEqual(validateSite(site), []);
  site.icon = './src/assets/icon.png';
  assert.deepEqual(validateSite(site), ['/icon must match pattern "^\\./.+\\.svg$"']);
});

test("a theme is a kit theme's name or the project's own CSS file", () => {
  const site = load('../examples/site.yaml');
  site.theme = './src/theme.css';
  assert.deepEqual(validateSite(site), []);
  site.theme = './public/theme.css';
  assert.match(validateSite(site)[0], /must match pattern/);
  site.theme = 7;
  assert.deepEqual(validateSite(site), ['/theme must be string']);
});

test('head takes meta and link tags without event handlers', () => {
  const site = load('../examples/site.yaml');
  site.head = [{ tag: 'meta', attrs: { property: 'og:image', content: 'https://example.dev/og.png' } }];
  assert.deepEqual(validateSite(site), []);
  site.head = [
    { tag: 'script', attrs: { src: 'https://example.dev/x.js' } },
    { tag: 'link', attrs: { onload: 'alert(1)' } },
  ];
  assert.deepEqual(validateSite(site), [
    '/head/0/tag must be one of: meta, link',
    '/head/1/attrs must match pattern "^(?!on)[a-z][a-z0-9:-]*$"',
    '/head/1/attrs property name must be valid',
  ]);
});

test("a project's sections are Astro or MDX files after a kit section", () => {
  const site = load('../examples/site.yaml');
  site.sections = [
    { file: './src/landing/a.mdx', after: 'hero' },
    { file: './src/landing/b.astro', after: 'install' },
  ];
  assert.deepEqual(validateSite(site), []);
  site.sections = [{ file: './src/landing/a.md', after: 'footer' }];
  assert.deepEqual(validateSite(site), [
    '/sections/0/file must match pattern "^\\./.+\\.(astro|mdx)$"',
    '/sections/0/after must be one of: hero, install, features, components, links',
  ]);
});
