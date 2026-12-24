import { AgentCard } from "@a2a-js/sdk";
import { createFileRoute } from "@tanstack/react-router";
import { agentCard } from "../../features/apps/agent.server.ts";
import { appsMayAsk } from "../../features/apps/login.server.ts";

export const Route = createFileRoute("/.well-known/agent-card.json")({
  server: {
    handlers: {
      GET: () => (appsMayAsk() ? Response.json(AgentCard.toJSON(agentCard())) : new Response(null, { status: 404 })),
    },
  },
});
