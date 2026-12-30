# Contributing to PocketSplit

Thanks for taking a look! PocketSplit is intentionally kept dependency-free (plain HTML, CSS, and JavaScript) so anyone can fork it, tweak it, and run it in seconds without installing anything.

## Running the project

Clone your fork and either open `index.html` directly or serve the folder locally:

```bash
git clone https://github.com/Raheesh05/pocketsplit.git
cd pocketsplit
python -m http.server 8080
```

Open `http://localhost:8080` in your browser. Reload after editing any file.

## Where things live

| File | Responsibility |
| --- | --- |
| `index.html` | Page layout, tabs, modals, and currency `<select>` options |
| `styles.css` | CSS variables (`:root` and `[data-theme="dark"]`), layout, responsive rules, print styles |
| `utils.js` | Pure helper functions exposed on `window.PocketSplitUtils` (formatting, rounding, balances, transfers, URL hash encoding, PNG card rendering) |
| `app.js` | App state, `localStorage` persistence, DOM rendering, event listeners |
| `sw.js` | Offline cache asset list (bump `CACHE_NAME` when adding/removing files) |

## Common recipes for adding features

### Add a currency
1. Add an entry to `CURRENCIES` in `utils.js`:
   ```js
   CHF: { symbol: "CHF ", locale: "de-CH", decimals: 2, label: "CHF" }
   ```
2. Add a matching `<option value="CHF">CHF</option>` inside `#currencySelect` in `index.html`.

### Add an expense category
1. Add an entry to `CATEGORIES` in `utils.js` (label, emoji, bar color).
2. Add an `<option>` inside `#expCategory` in `index.html`.
3. Add a filter chip button inside `#categoryFilters` in `index.html`.

### Add a new split method
1. Add a button in `.split-method-tabs` inside `index.html` with a `data-method` attribute.
2. Handle that method in `computeExpenseSharesCents()` inside `utils.js` (return an object mapping `memberId -> cents`, summing exactly to `toCents(expense.amount)`).
3. Update `renderSplitEditor()` and `updateSplitPreviews()` in `app.js` to render its inputs and validate them.

### Change the PNG share card
Edit `renderShareCardCanvas()` in `utils.js`. It draws directly onto the `#shareCanvas` (`760x460`) using the Canvas 2D API.

### Add a new file
If you add a new CSS/JS file, include it in `ASSETS` inside `sw.js` and bump `CACHE_NAME` (e.g. `pocketsplit-v2`) so offline users get the update.

## Pull request guidelines

- Keep PRs focused on one change or fix at a time.
- Avoid introducing build steps or heavy libraries unless it's really necessary (discuss in an issue first).
- Double-check your math with tricky cases:
  - 3-way splits like `100 / 3` (make sure net balances still sum to `0`)
  - Groups with 2 people and groups with 6+ people
  - Removing a member who is already part of an expense
  - Light mode, dark mode, and mobile viewport width
- Check JS syntax if you have Node installed:
  ```bash
  node --check utils.js
  node --check app.js
  ```

## Ideas open for contribution

If you're looking for something to build:
- Export/import backups as JSON or CSV
- Custom per-expense tax/tip toggle inside the Group Ledger
- Recurring expenses (e.g. monthly rent or subscriptions)
- Keyboard shortcuts for fast expense entry
- Receipt image attachment (stored locally in IndexedDB)
- Accessibility audit & screen reader improvements

Open an issue if you want to claim one or pitch something else.
