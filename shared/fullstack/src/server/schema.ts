// Every table of the project. Each feature keeps its own, and a new one gets a line here.
// After a change: bun run db:generate, then read the SQL it wrote.
export * from "../features/account/tables.server.ts";
export * from "../features/catalogue/tables.server.ts"; // example
export * from "../features/reservations/tables.server.ts"; // example
