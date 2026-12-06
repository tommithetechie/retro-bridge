# retro-bridge

Pick an old machine and its ports, get the best way to move files onto it and off it: parts, steps, pitfalls, and a printable card.

Built with Grok Build + Grok Bot.

This first cut is one machine, a generic Windows 98 PC, and three methods.

## Run it locally

Any static file server works. From the repository root:

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/`. The page fetches `data/catalog.json`. Opening `index.html` as a file does not load that fetch.

Tick the ports that are actually on the machine. The first matching method is the catalog's suggestion (`preference` in the data), not a measured speed. Print with the button or the browser's print command. Print CSS hides the picker and keeps the card.

## Check the data

```sh
node test/validate-catalog.mjs
```

No install step. The script checks `data/catalog.json` against `schema/catalog.schema.json`, checks that port and operating-system ids resolve, and checks that every URL cited by a claim is listed on that method.

## Add a machine

Edit `data/catalog.json`. The shape is documented in `docs/data-schema.md`.

1. Reuse a port or operating-system id, or add one.
2. Add a machine with a sourced summary, the ports the picker should offer, and `"storage_limits": []` until card-size notes exist.
3. Add methods whose requirements name that operating system and those ports. Each part, step, pitfall, and summary is a claim with at least one source URL. Mark `needs_check` when the sentence is not confirmed beyond that page. Do not add prices or part numbers.
4. Run the checker above.

`storage_limits` is the later slot for CF/SD size and partition limits. The page does not render it yet. Limits that already change a method are pitfalls on that method.
