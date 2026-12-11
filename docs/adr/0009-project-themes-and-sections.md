# 9. Projects bring their own theme and landing sections

Status: accepted, 2026-12-11

## Context

Each consuming project with its own brand so far got a theme in the kit: `porridge` for kasha, `sieve` for sito, `vortex` for myks. None of them is reused by another project, yet each one adds font dependencies to the kit and needs a kit release before the project can change a color. sklad's redesign would add a fourth.

sklad's design also has a landing section the kit does not have: three cards, one per way into the vault. It also puts the app icon above the hero title, a tagline line between the title and the description, and the logo with the license in the footer. ADR 0004 keeps the landing layout in the kit, and ADR 0006 added data-driven sections (`diff`, `tree`) for needs two projects shared. A data-driven section for every one-off need would grow the schema the same way one-off themes grow the themes directory.

## Decision

- `theme:` takes either a kit theme's name or a path to the project's own CSS file under `src/` (`./src/theme.css`), since Starlight refuses CSS under `public/`. Starlight resolves the path against the docs directory. The file follows the same rule as a kit theme: tokens and heading fonts, no layout. It imports fonts from `@fontsource` packages in the project's own `package.json`.
- `sections:` names Astro or MDX files in the docs directory, each placed after one of the kit's sections: `install`, `features`, `components` or `links`. The kit imports them through its `virtual:docs-kit/site` module, since Astro imports only paths known at build time, and renders each in a `<section>` of the landing page. Projects add sections; they never replace or reorder the kit's.
- `head:` adds `meta` and `link` tags to every page, such as an Open Graph image, as site-wide defaults: Starlight lets a page's own frontmatter tag with the same name or property win. Scripts stay in `analytics:`, and no `on*` attribute is accepted.
- `icon:` puts an SVG above the hero title. It rides in Starlight's tagline slot like the eyebrow, and CSS moves it first, since the hero has no other slot.
- `subtitle:` adds a line between the hero title and the description, set larger than the description, for a design that leads with a short tagline. It is opt-in: kasha and sito set both `tagline` and `description`, and their heroes stay as they are.
- `footer:` adds a line with the logo to the foot of every page, after Starlight's own footer. The kit overrides Starlight's `Footer` only when it is set, as it does `SiteTitle` for `versions:`.
- `art:` also takes an HTML fragment, for a hero picture made of text, which is easier to keep sharp and editable as HTML than as SVG text.
- The kit's named themes stay as presets. Moving `porridge`, `sieve` and `vortex` into their projects is left to those projects.

## Consequences

- A project's design changes without a kit release, and the kit's dependencies stop growing with each design.
- The kit can no longer check that a project's theme changes only look, or that its sections follow the kit's visual language; that is the project's responsibility. CI builds the fixture with a project theme and keeps checking that only CSS differs.
- Project sections get no Markdown content styles, since the landing page is `not-content`; they style themselves with theme tokens or use Starlight's components.
- The files `site.yaml` names (theme, sections, logo, illustrations, icon) are current-branch content: versioned builds lay the default branch's copies over the tag's, like `site.yaml` itself. Before, a tag's `src/assets` replaced the current logo and illustrations. Files those files import are not restored.
