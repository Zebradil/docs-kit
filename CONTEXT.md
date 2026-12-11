# docs-kit

Shared kit that gives small OSS projects the same docs structure with swappable designs.

## Glossary

- **Consuming project**: a repository that uses docs-kit for its docs site. It owns `docs/site.yaml`, the hand-written pages, and the files `site.yaml` names (logo, illustrations, its own theme and sections); everything else comes from the kit.
- **Content contract**: the rules every consuming project follows: `docs/site.yaml` validated by `schema/site.schema.json`, plus the Diátaxis page tree (getting-started, guides, concepts, reference). The landing page is rendered from `site.yaml` and the files it names.
- **Layout**: page structure shared by all consuming projects: landing page, sidebar, page chrome. Lives in the kit; a consuming project never overrides it, but may add sections to the landing page.
- **Project section**: a landing section the consuming project writes itself, as an Astro or MDX file named in `sections:`, placed after the hero or one of the kit's sections. It adds to the layout and never replaces a kit section.
- **Theme**: a CSS file of design tokens (colors, fonts, spacing, radii) selected by `theme:` in `site.yaml`: one the kit ships, or the project's own `./…css` file. Changes look only; anything structural is a layout change.
- **Refgen**: the step that generates `reference/` pages from code (CLI `--help` today). Reference pages are generated only, never hand-written, and CI fails when they are stale.
- **Docs version**: a release's docs, `vX.Y`, rebuilt from the content of its newest patch tag with the current kit and served at `/vX.Y/`. The default branch's docs stay at the site root.
- **Gap report**: output of the `docs-audit` skill: each place a consuming project falls short of the content contract, with severity, evidence, and an action sized for one `docs-write` commit.
