import { createServer } from "node:http";
import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./db/prisma";
import { initRealtime } from "./realtime/io";

const app = createApp();
const httpServer = createServer(app);
initRealtime(httpServer);

httpServer.listen(env.PORT, () => {
  console.log(`[API] AS LIVRAISON demarree sur http://localhost:${env.PORT}`);
  console.log(`[API] Environnement : ${env.NODE_ENV}`);
  console.log(`[API] Documentation : voir backend/docs/API.md`);
});

async function shutdown(signal: string) {
  console.log(`[API] Signal ${signal} recu, arret en cours...`);
  httpServer.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
