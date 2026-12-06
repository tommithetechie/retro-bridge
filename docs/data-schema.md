# Retro Bridge data schema

The page reads one file, `data/catalog.json`. `schema/catalog.schema.json` is a JSON Schema (draft 2020-12) for that file. `node test/validate-catalog.mjs` checks the file against the schema and checks that every id reference resolves. It has no dependencies.

`schema_version` is `1`. Adding a field is fine if you update the schema and the checker. Renaming a field that the page already reads needs a page change in the same edit.

## How a recommendation is chosen

A method is shown when all of these are true:

- The machine and the method share an operating system id.
- Every id in `requirements.ports_all` is ticked.
- If `requirements.ports_any` is not empty, at least one of those ids is ticked.

Matches are ordered by `preference`, lowest first. That number is the catalog's suggested order. It is not a measured speed, cost, or difficulty. Say why in `preference_reason`, and cite that reason.

`direction` is `onto`, `off`, or `both`.

## Claims and sources

Anything that asserts a fact is a claim:

```json
{ "text": "One sentence.", "sources": ["https://example.com/doc"], "needs_check": false }
```

`sources` is required and must contain at least one `http` or `https` URL. `needs_check: true` means the sentence is not confirmed beyond that page. Leave the flag off when the cited page states the fact directly.

Do not put prices, shop links, or part numbers in a claim. If a limit depends on a BIOS or a card you have not confirmed, leave it out or mark `needs_check`.

Every URL used by a method's summary, preference reason, parts, steps, and pitfalls must also appear in that method's `sources` array. The page turns `sources` into footnotes.

Ports and operating systems are labels. Add a `description` claim on a port only when the label is not enough and you can cite it.

## Slot for card and partition limits

`machine.storage_limits` is an array, empty in this first catalog. The page does not render it yet. A later entry looks like:

```json
{
  "id": "example-limit",
  "media": ["compactflash"],
  "claim": {
    "text": "Cited limit sentence.",
    "sources": ["https://example.com/limit"]
  }
}
```

`media` values are `compactflash`, `sd`, `ide-disk`, or `other`. Filesystem and BIOS notes that already affect a method belong in that method's `pitfalls` so the card shows them now.

## Add a machine

1. Add any new operating system or port once, under `operating_systems` or `ports`. Reuse ids that already exist.
2. Add a machine object: `id`, `name`, a sourced `summary`, `operating_systems`, the `ports` the picker should offer, and `storage_limits` (use `[]` until you have cited limits).
3. Add methods, or reuse a method whose requirements already name those operating systems and ports. A method that no machine can tick fails the checker.
4. Run `node test/validate-catalog.mjs`.

## Add a port or a method

A new port is an `{ "id", "label" }` row. A machine does not gain that checkbox until its `ports` array lists the id.

A new method needs requirements, at least one part, one step, one pitfall, and a `sources` list that covers every claim. Set `preference` beside the methods a person might see at the same time. Two methods may share a number; the page keeps file order after that.

Ids are lowercase words separated by hyphens.
