# LED configurator

Sizes an LED video wall: wall and cabinet grid, resolution, area, diagonal, power, heat, weight. Blueprint and render views, print to PDF.

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # calculation checks
npm run build
```

Catalog: `src/data/models.json`, iMore module-based LEDs (32×16 = 320×160 mm, 25×25 = 250×250 mm) from the ClickUp Product Master list. Power, weight, brightness and refresh are left out until a datasheet confirms them; the UI shows a dash. Pixel counts are confirmed only for P2.5 (128×64); the rest are size ÷ pitch, rounded. Rules for agents and the theme: `AGENTS.md`.

## Real-time collaboration (optional)

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (see `.env.example`, and add both in Vercel project env vars). The **Collaborate** button then creates a `#room=…` link; everyone who opens it edits the same walls live and sees how many people are online. Edits merge per wall and per field, so two people changing different walls never overwrite each other (the same field edited at once goes to the later change). Each person gets a color and name: the wall list shows who is on which wall, and their pointer shows live on the blueprint. Uploaded files stay on the device that added them. Without the variables the button is hidden.
