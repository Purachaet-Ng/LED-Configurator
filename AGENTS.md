# LED configurator

Vite + React + TypeScript + Tailwind v4 + shadcn/ui, styled with the ThunderOne design system.

- UI rules: the `thunderone-ui` skill from https://github.com/rdThunderThailand/-thunder-design-system (DS-01…DS-16). No Workspace profile exists for this tool, so only the core rules apply.
- Theme classes only (`bg-card`, `text-muted-foreground`, `rounded-xl`, `text-title-card`…). No Tailwind palette, no `bg-[#…]`, no dark mode. Icons: `lucide-react`, 16px.
- Theme package is vendored: `vendor/rdthunderthailand-thunderone-theme-1.0.0.tgz`. To update, rebuild it in the design-system repo (`tsc`, copy `src/tailwind` to `tailwind`, brand SVGs to `brand`, `npm pack`) and re-install the tgz. Switch to GitHub Packages once a `read:packages` token is in `~/.npmrc`.
- Math lives in `src/lib/led.ts` (`npm test`): wall maths and `patchWall`. The app holds up to `MAX_WALLS` separate named walls, each with its own wall size, indoor/outdoor setup, model, module grid and content. Catalog is the iMore module list in `src/data/models.json` (source: ClickUp Product Master). Power, weight, brightness and refresh are optional per model; missing ones show a dash and totals stay empty. Check `cabinetPx` against the datasheet before trusting resolution for non-P2.5 pitches. `SPARE_RATIO` and `CONTROLLER_PX` are planning assumptions.
- Board page (`?view=board`, `src/components/board/`): React Flow canvas with walls, reference photos and pinned comments. Keep components free of Vite-specific code (only `src/lib/collab.ts` reads `import.meta.env`) so they can move to Next.js (ThunderOne) later. Pure board logic: `src/lib/board.ts` (`npm test`).
