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

## Open from a link (for bots and agents)

Send a link with the sizes in the query string and the page opens with that wall and a screen close to the size asked for. No backend or account needed.

```
https://led-configurator.vercel.app/?wall=5x5&screen=2x3
```

| Param | Meaning | Example |
|---|---|---|
| `wall` | Wall width × height (required) | `wall=5x5` |
| `screen` | Screen width × height wanted | `screen=2x3` |
| `unit` | `m` (default), `cm` or `mm`, for both sizes | `unit=cm` |
| `env` | `indoor` or `outdoor` | `env=outdoor` |
| `model` | A catalog id from `src/data/models.json` | `model=…` |
| `name` | Wall name, up to 40 characters | `name=Lobby` |

Sizes are width × height; write the separator as `x`. The screen is rounded to whole modules, so the actual size can differ a little from the request (the page shows the difference). Invalid values are ignored: without a valid `wall` the link opens the normal start page, and a bad `screen` keeps the wall with the default screen. Wall and screen must be 0.1–100 m. The parameters are removed from the address bar after load, so a reload keeps the user's later edits.

Example line for a bot prompt:

> When the user asks for an LED screen of A×B meters on a wall of C×D meters, reply with `https://led-configurator.vercel.app/?wall=CxD&screen=AxB` (numbers in meters, width first, no spaces) and say the real size may differ slightly because it uses whole modules.
