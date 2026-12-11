import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import { parse } from 'yaml';
import { validateSite } from '../../schema/validate.mjs';

const kitPath = (path) => fileURLToPath(new URL(path, import.meta.url));

/** Builds the whole Astro config of a consuming project from its site.yaml (path relative to the working directory). */
export default function docsKit({ site: sitePath = 'site.yaml' } = {}) {
  const site = parse(readFileSync(sitePath, 'utf8'));
  const errors = validateSite(site);
  if (errors.length) throw new Error(`${sitePath} is invalid:\n  ${errors.join('\n  ')}`);

  // Hosting is GitHub Pages per repo: https://github.com/<owner>/<repo> is served at https://<owner>.github.io/<repo>,
  // or at the root of its custom domain.
  const [owner, repo] = new URL(site.repo).pathname.split('/').filter(Boolean);
  const root = site.domain ? '' : `/${repo}`;
  // Set by docs-kit-versions when it builds a release's docs into <root>/<version>/.
  const version = process.env.DOCS_KIT_VERSION ?? '';
  if (!/^[\w.-]*$/.test(version)) throw new Error(`DOCS_KIT_VERSION '${version}' is not a path segment`);
  const base = version ? `${root}/${version}` : root;

  // Starlight links public/favicon.svg itself; these are linked only when the project ships them.
  const icons = [
    ['favicon.ico', { rel: 'icon', sizes: '32x32' }],
    ['apple-touch-icon.png', { rel: 'apple-touch-icon' }],
  ]
    .filter(([file]) => existsSync(`public/${file}`))
    .map(([file, attrs]) => ({ tag: 'link', attrs: { ...attrs, href: `${base}/${file}` } }));
  // A release's docs stay readable but out of search results, which should point at the current docs.
  const noindex = version ? [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }] : [];
  // A project's own theme is a './' path, which Starlight resolves against the project root, the docs directory.
  const theme = site.theme?.startsWith('./') ? site.theme : kitPath(`themes/${site.theme ?? 'default'}.css`);

  return defineConfig({
    site: site.domain ? `https://${site.domain}` : `https://${owner.toLowerCase()}.github.io`,
    base: base || '/',
    vite: { plugins: [siteModule(site, { version, root: `${root}/` })] },
    integrations: [
      starlight({
        title: site.name,
        description: site.tagline,
        logo: site.logo && (site.logo.dark ? { light: site.logo.light, dark: site.logo.dark } : { src: site.logo.light }),
        head: [
          ...icons,
          ...noindex,
          ...(site.analytics
            ? [{ tag: 'script', attrs: { src: site.analytics.script, defer: true, ...site.analytics.attributes } }]
            : []),
          ...(site.head ?? []),
        ],
        social: [{ icon: 'github', label: 'GitHub', href: site.repo }],
        // A release's pages live in a tag, which GitHub cannot edit.
        editLink: version ? {} : { baseUrl: `${site.repo}/edit/main/docs/` },
        components: {
          ...(site.versions && { SiteTitle: kitPath('SiteTitle.astro'), Banner: kitPath('Banner.astro') }),
          ...(site.footer && { Footer: kitPath('Footer.astro') }),
        },
        customCss: [kitPath('layout.css'), theme],
        sidebar: [
          { label: 'Getting started', slug: 'getting-started' },
          ...['Guides', 'Concepts', 'Reference'].map((label) => ({
            label,
            items: [{ autogenerate: { directory: label.toLowerCase() } }],
          })),
        ],
      }),
      {
        name: 'docs-kit',
        hooks: {
          'astro:config:setup': ({ injectRoute }) => {
            injectRoute({ pattern: '/', entrypoint: kitPath('Landing.astro') });
            injectRoute({ pattern: '/[...slug].md', entrypoint: kitPath('page.md.mjs') });
            injectRoute({ pattern: '/[name].txt', entrypoint: kitPath('llms.txt.mjs') });
          },
        },
      },
    ],
  });
}

/**
 * Exposes the validated site.yaml to the kit's components as `virtual:docs-kit/site`, with the docs version being built
 * ('' for the default branch), the site root URL path, where versions.json lives, and the project's own landing
 * sections as components, since Astro can import only paths known at build time.
 */
function siteModule(site, { version, root }) {
  const id = 'virtual:docs-kit/site';
  const sections = site.sections ?? [];
  const code = [
    ...sections.map((s, i) => `import Section${i} from ${JSON.stringify(resolve(s.file))};`),
    `export default ${JSON.stringify(site)};`,
    `export const version = ${JSON.stringify(version)};`,
    `export const root = ${JSON.stringify(root)};`,
    `export const sections = [${sections.map((s, i) => `{ after: ${JSON.stringify(s.after)}, Component: Section${i} }`).join(', ')}];`,
  ].join('\n');
  return {
    name: 'docs-kit-site',
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load: (resolved) => (resolved === `\0${id}` ? code : undefined),
  };
}
