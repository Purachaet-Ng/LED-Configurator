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

## Board (canvas page)

Open **Board** in the sidebar (`/?view=board`). Every wall from the configurator is a card on a pannable, zoomable canvas ([React Flow](https://reactflow.dev), MIT). Drag walls to arrange them, add up to 3 reference photos per wall (idea or real site; photos are shrunk to about 200 KB), and pin comments with threads, resolve and delete. Walls come from the same saved copy as the configurator, so they appear on the board without extra steps. Board items (positions, photos, comments) are saved in this browser, one board per room.

With the Supabase variables set, **Collaborate** on the board uses the same `#room=` link as the configurator: everyone in the room sees moves, photos, comments, who is online and live pointers. Board items sync over a second Broadcast channel (`ledboard:<room>`, last write wins per item, no tables). Photos travel inside the realtime messages, so they are not stored anywhere once everyone leaves the room; a person who joins later gets them from whoever is still there. Sized for 1-4 people, 1-6 walls, 1-3 photos per wall. Logic is in `src/lib/board.ts` (tested) and `src/lib/use-board.ts`; the page is in `src/components/board/`.
