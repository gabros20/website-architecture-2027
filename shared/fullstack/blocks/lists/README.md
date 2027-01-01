# Long lists, search and export

A list that can grow needs pages from the first day. Page by "older than this one", not by number: page 900 is as fast as page 1, and nothing is shown twice when somebody adds a row meanwhile.

```ts
pageOf(await db.select({ id: notes.id, createdAt: notes.createdAt, text: notes.text }).from(notes)
  .where(and(eq(notes.userId, userId), older(notes.createdAt, notes.id, after), contains(notes.text, q)))
  .orderBy(...newest(notes.createdAt, notes.id)).limit(size + 1), size); // index on (user_id, created_at, id)
```

`projectsOf` in [teams](../teams/README.md) is a list that uses it.

- The columns you sort by need an index in the same order. The last one is unique, or equal rows get lost.
- Keep the position in the address (`?after=…`), so Back and a shared link work.
- Search in a small table is `ilike`. Escape `%` and `_`. From about 100,000 rows add the `pg_trgm` index.
- An export reads page by page, so it never holds the whole list in memory.

## What is in it

| | |
| --- | --- |
| Used by | [public-api](../public-api/README.md), [teams](../teams/README.md) |
| Pages | none |
| Tables | `listed` |
| To call from your code | `contains`, `csvAnswer`, `csvLine`, `csvOf`, `newest`, `older`, `pageOf` |
| Tests | `src/features/lists/lists.test.ts` |

## Where it stops

- There is no table on a page, and no query of its own. These are the pieces of one: where a page starts, the order, the search, the file.
- **It doesn't know whose rows they are.** The person or the team stands in your `where`.
- It goes forward only, in one order. It knows no page numbers and no total.
- The search looks at one column.

## Build on it

- **A list of yours:** copy `projectsOf` and `exportProjects` from [teams](../teams/README.md) and change the columns, the `where` and the index. All three belong together.
- **The address of an export** is a route that answers with `csvAnswer("projects", exportProjects(…))`. It sends as fast as the visitor reads, and stops when they leave.
- **Another order** is another index and another position in `older` and `pageOf`. Offer two or three, not every column.
- **A total** is a query of its own, and slow in a large table. Say "more than 1,000" when that is enough.
- **Keep:** `csvLine` puts a sign before text that a spreadsheet would calculate. Export through `csvOf`, never by joining strings.
