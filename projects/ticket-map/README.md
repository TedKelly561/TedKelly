# Ticket Map demo

A dark-mode dispatch map: open service tickets across the US, colored by how long
each customer has waited since their parts arrived, with a "by tech" view and
blinking pins for tickets that still need a technician.

Every ticket here is made up (`demo-data.js`): invented vendors, technicians,
customers and case numbers. It does not connect to any account, sheet or server.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The page |
| `app.js` | Map, colors, hover cards, side panel |
| `demo-data.js` | The made-up tickets (same set on every load) |
| `states.json` | US state outlines |

## Putting it on a site

It's plain static files, so any host works:

- **Its own page:** copy the folder to the site (for example `/projects/ticket-map/`) and link to `index.html`.
- **Inside another page:** embed it with
  `<iframe src="/projects/ticket-map/index.html" style="width:100%;height:720px;border:0" loading="lazy" title="Ticket Map demo"></iframe>`
- Keep the files together; the page loads `states.json`, `demo-data.js`, `app.js` and `vendor/` from its own folder.

Open `index.html` through a web server (or the site itself), not by double-clicking: browsers block
`states.json` on `file://` pages. For a quick local look: `python3 -m http.server` in this folder.

## Outside resources

d3 7.9.0 and topojson-client 3.1.0 are served from this folder (`vendor/`, with their licenses), so the map does not depend on a CDN. Fonts: IBM Plex from Google Fonts.

## Credits

State outlines: us-atlas 3.0.1 (ISC license), from U.S. Census Bureau data.
