SEO Meta Tag Visualizer (MVP)

Overview
- Server-side fetch + parse of a URL’s HTML.
- Extracts key SEO tags (title, description, canonical, robots, Open Graph, Twitter).
- Validates against common best practices and generates simple previews.

Project Structure
- `server.js` — Express server exposing `POST /api/analyze` and serving static UI under `public/`.
- `public/` — Static single-page UI (`index.html`, `styles.css`, `app.js`).
- `package.json` — Dependencies and scripts.

Run locally
1. Ensure Node.js 18+ is installed.
2. Install dependencies: `npm install`.
3. Start server: `npm run start`.
4. Open http://localhost:3000 and analyze a URL.

API
- `POST /api/analyze` with JSON body `{ "url": "https://example.com" }`.
- Response includes `tags`, `checks`, `score`, `rating`, and `preview` objects.

Notes
- The server sets a desktop User-Agent to reduce the chance of servers blocking the request.
- Only HTML is parsed; pages rendered client-side by JS may require prerendering services for full fidelity.
- Scoring is heuristic and intentionally simple for MVP.

Next ideas
- Multiple URL analysis and CSV/PDF export.
- Screenshot of preview cards.
- Richer rules (H1 consistency, image dimensions/min size, locale, etc.).

