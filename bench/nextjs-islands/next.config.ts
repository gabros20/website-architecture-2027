import type { NextConfig } from "next";

export default {
  output: "export",
  agentRules: false,
  experimental: { agentUpgrade: false },
  // The repository around this folder has a lockfile too. Without this, Next.js takes that folder as the project.
  turbopack: { root: import.meta.dirname },
} satisfies NextConfig;
