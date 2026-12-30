# PocketSplit

A lightweight bill and group expense splitter that runs completely in the browser. No accounts, no backend, no build step.

Live app: https://Raheesh05.github.io/pocketsplit/

## What it does

- **Group Ledger** — Track shared expenses for trips, flatmates, or dinners. Search and filter by category.
- **4 split methods** — Equal, exact amounts, percentages, or shares (e.g. `2x` / `1x`). Rounding happens in integer cents/paisa so totals always balance to zero.
- **Settle-up plan** — Reduces IOUs to the fewest possible transfers. One click records a settlement payment.
- **Quick Bill & Tip** — Split a single restaurant receipt by item (tap who shared each dish) or evenly, with proportional tax/GST and tip. Save it straight to the ledger if needed.
- **Multi-currency** — `INR`, `USD`, `EUR`, `GBP`, `AED`, `SGD`, `AUD`, `CAD`, and `JPY`.
- **Share & export** — Copy a plain-text summary for chat apps, copy a shareable URL (state is encoded in `#s=...`), download a PNG receipt card, or print/save as PDF.
- **Local & offline** — Everything is stored in `localStorage`. Includes a service worker and web app manifest for basic offline/PWA support.

## Run locally

Double-click `index.html` in any browser to use it right away.

If you want to test service worker caching or shareable links over HTTP:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Project structure

```
pocketsplit/
├── index.html       # Markup, modals, and layout
├── styles.css       # Light/dark theme tokens, layout, and print styles
├── utils.js         # Currency formatting, split math, settle-up solver, share card
├── app.js           # UI state, localStorage persistence, and event wiring
├── manifest.json    # PWA manifest
├── sw.js            # Service worker for offline caching
└── CONTRIBUTING.md  # Guide for adding features and sending PRs
```

There are no external JS dependencies or build tools — edit a file and refresh the browser.

## Contributing

Bug reports, ideas, and pull requests are welcome. Check [CONTRIBUTING.md](CONTRIBUTING.md) for quick guides on adding currencies, categories, split modes, or UI improvements.

## License

[MIT](LICENSE)
