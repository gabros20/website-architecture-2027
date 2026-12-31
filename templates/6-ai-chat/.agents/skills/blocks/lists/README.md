# Long lists, search and export

A list that can grow needs pages from the first day. Page by "older than this one", not by number: page 900 is as fast as page 1, and nothing is shown twice when somebody adds a row meanwhile.

Needs [teams](../teams/README.md) for its example. For a list of one person use `user_id` in place of the team.

- The columns you sort by need an index in the same order. The last one is unique, or equal rows get lost.
- Keep the position in the address (`?after=…`), so Back and a shared link work.
- Search in a small table is `ilike`. Escape `%` and `_`. From about 100,000 rows add the `pg_trgm` index.
- An export reads page by page, so it never holds the whole list in memory.

## What is in it

| | |
| --- | --- |
| Brings along | [teams](../teams/README.md) |
| Used by | [public-api](../public-api/README.md) |
| Pages | none |
| Tests | `src/features/teams/list.test.ts` |

## Where it stops

- There is no table on a page. The query, the search and the export are here, for the projects of a team as the example.
- It goes forward only, in one order. It knows no page numbers and no total.
- The search looks at one column.

## Build on it

- **A list of yours:** copy `list.server.ts` beside your table and change the columns, the `where` and the index. All three belong together.
- **Another order** is another index and another position in `after`. Offer two or three, not every column.
- **A total** is a query of its own, and slow in a large table. Say "more than 1,000" when that is enough.
- **Keep:** `csvLine` puts a sign before text that a spreadsheet would calculate. Export through it, never by joining strings.
