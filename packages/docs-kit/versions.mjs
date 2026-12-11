#!/usr/bin/env node
// Builds the docs of past releases next to the default branch's site in dist/: the newest patch tag (vX.Y.Z) of each
// minor version that `versions:` in site.yaml selects, at dist/vX.Y/, and the list of all of them in dist/versions.json.
// Each release's pages, assets and public files come from its tag; site.yaml, the files it names, dependencies and the
// kit come from the working tree, so every version is built with the current kit, theme and landing page.
// Usage, from the docs directory after `astro build`: docs-kit-versions [--default-branch main]
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';

/**
 * Release tags grouped by minor version, newest first, each with its newest patch and its release line: the major
 * version, or `0.<minor>` below 1.0, where semver lets every minor break. Pre-releases are skipped.
 */
export function minorVersions(tags) {
  const newest = new Map();
  for (const tag of tags) {
    const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
    if (!match) continue;
    const [major, minor, patch] = match.slice(1).map(Number);
    const name = `v${major}.${minor}`;
    if (!newest.has(name) || newest.get(name).patch < patch) newest.set(name, { name, tag, major, minor, patch });
  }
  return [...newest.values()]
    .sort((a, b) => b.major - a.major || b.minor - a.minor)
    .map(({ name, tag, major, minor }) => ({ name, tag, line: major ? `${major}` : `0.${minor}` }));
}

/**
 * The minor versions to publish, newest first: the `minors` newest, the newest of each of the `majors` newest release
 * lines, and the pinned ones.
 */
export function selectVersions(candidates, { majors = 3, minors = 3, pin = [] } = {}) {
  const lines = [...new Set(candidates.map((c) => c.line))].slice(0, majors);
  const newestOfLine = lines.map((line) => candidates.find((c) => c.line === line));
  return candidates.filter((c, i) => i < minors || newestOfLine.includes(c) || pin.includes(c.name));
}

// Copied from a tag into the build: content replaces the working tree's, the others are laid over it.
const fromTag = ['src/content/docs', 'src/assets', 'public'];
const skipped = /^(node_modules|dist|\.astro)(\/|$)/;

// `<tag>:./<path>` resolves the path against the working directory `dir`, wherever the docs directory is in the repo.
const hasPath = (dir, tag, path) => spawnSync('git', ['cat-file', '-e', `${tag}:./${path}`], { cwd: dir }).status === 0;

/** Files site.yaml names, relative to the docs directory: they belong to the current site, not to a release. */
export function namedFiles(site) {
  return [
    site.logo?.light,
    site.logo?.dark,
    site.art,
    site.flow?.art,
    site.icon,
    site.theme?.startsWith('./') && site.theme,
    ...(site.sections ?? []).map((s) => s.file),
  ].filter(Boolean);
}

/**
 * Fills `work` with the docs directory `dir`, the content, assets and public files of `tag` over it, and the current
 * copies of the files site.yaml names back on top, since a tag's copies can be older.
 */
export function prepare(dir, work, tag, site) {
  cpSync(dir, work, { recursive: true, filter: (src) => !skipped.test(relative(dir, src)) });
  rmSync(join(work, fromTag[0]), { recursive: true, force: true });
  // Pathspecs are relative to the working directory, and so are the archived paths.
  const archive = execFileSync('git', ['archive', tag, '--', ...fromTag.filter((p) => hasPath(dir, tag, p))], {
    cwd: dir,
    maxBuffer: 1 << 30,
  });
  execFileSync('tar', ['-x', '-C', work], { input: archive });
  // shortcut: only the named files are restored, not local files they import; restore those too if a theme or section
  // ever imports one from src/assets.
  for (const file of namedFiles(site)) cpSync(join(dir, file), join(work, file));
}

function main() {
  const { values } = parseArgs({ options: { 'default-branch': { type: 'string', default: 'main' } } });
  const site = parse(readFileSync('site.yaml', 'utf8'));
  if (!site.versions) throw new Error('site.yaml has no `versions:`; nothing to build');

  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
  const candidates = minorVersions(git('tag', '--list', 'v*').split('\n')).filter(({ tag }) =>
    hasPath('.', tag, fromTag[0]),
  );
  for (const name of (site.versions.pin ?? []).filter((n) => !candidates.some((c) => c.name === n))) {
    console.log(`::warning::Pinned docs version ${name} has no vX.Y.Z tag with ${fromTag[0]}`);
  }

  const built = [];
  for (const { name, tag } of selectVersions(candidates, site.versions)) {
    const out = resolve('dist', name);
    // Inside the docs directory, so the build finds node_modules by walking up; a symlink confuses Astro's paths.
    mkdirSync('.astro', { recursive: true });
    const work = mkdtempSync(resolve('.astro/version-'));
    try {
      prepare('.', work, tag, site);
      console.log(`Building ${name} from ${tag}`);
      const astro = resolve('node_modules/.bin/astro');
      const result = spawnSync(astro, ['build', '--outDir', out], {
        cwd: work,
        env: { ...process.env, DOCS_KIT_VERSION: name },
        stdio: 'inherit',
      });
      if (result.status !== 0) throw new Error(`astro build exited with ${result.status ?? result.signal}`);
      built.push(name);
    } catch (error) {
      // One release that no longer builds with the current kit must not block publishing the others.
      console.log(`::warning::Skipped the ${name} docs (${tag}): ${error.message}`);
      rmSync(out, { recursive: true, force: true });
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  const latest = candidates[0]?.name;
  const versions = [
    { name: values['default-branch'], path: '' },
    ...built.map((name) => ({ name, path: `${name}/`, ...(name === latest && { latest: true }) })),
  ];
  mkdirSync('dist', { recursive: true });
  writeFileSync('dist/versions.json', `${JSON.stringify(versions, null, 2)}\n`);
  console.log(`Wrote dist/versions.json: ${versions.map((v) => v.name).join(', ')}`);
}

// npx runs this through a symlink in node_modules/.bin; tests import it for minorVersions.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main();
