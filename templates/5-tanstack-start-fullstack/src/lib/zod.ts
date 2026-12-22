import { z } from "zod";

// Zod speeds itself up with generated code, which the security policy forbids. Firefox reports even the attempt.
// It has to be off before the first schema exists, so import z from this file everywhere.
z.config({ jitless: true });

export { z };
