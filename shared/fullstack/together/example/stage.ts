// What the examples in the guides take for granted: who is signed in, and what came from the form. Only
// scripts/examples.ts uses this.
import type { Db, Tx } from "../../server/db.server.ts";
import type { Job } from "../jobs/store.server.ts";

export declare const picture: (job: Job<{ id: string; prompt: string }>, db: Db) => Promise<void>;
export declare const draw: (job: Job<{ id: string }>, db: Db) => Promise<void>;
export declare const db: Db;
export declare const tx: Tx;
export declare const request: Request;
export declare const wake: () => void;
export declare const t: { newsletter: { agree: string } };
export declare const user: { id: string };
export declare const tool: { id: string; units: number };
export declare const id: string;
export declare const userId: string;
export declare const staffId: string;
export declare const source: string;
export declare const typed: string;
export declare const prompt: string;
export declare const q: string | undefined;
export declare const after: string | undefined;
export declare const size: number;
export declare const starts: Date;
export declare const ends: Date;
export declare const inTwoWeeks: Date;
export declare const inAMonth: Date;
export declare const from: Date;
export declare const to: Date;
