import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env";
import { prisma } from "../db/prisma";
import { verifyToken } from "../utils/jwt";

let io: Server | null = null;

export function getIO(): Server | null {
  return io;
}

export function initRealtime(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins.length > 0 ? env.corsOrigins : "*",
      credentials: true,
    },
  });

  io.use((socket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ??
        (socket.handshake.headers.authorization?.startsWith("Bearer ")
          ? socket.handshake.headers.authorization.slice(7)
          : undefined);
      if (!token) return next(new Error("Jeton manquant"));
      const payload = verifyToken(token);
      socket.data.user = payload;
      next();
    } catch {
      next(new Error("Jeton invalide"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user as { sub: string; role: string };
    socket.join(`user:${user.sub}`);
    if (user.role === "ADMIN" || user.role === "OPERATOR") {
      socket.join("staff");
    }

    socket.on("parcel:join", async (parcelId: string, ack?: (ok: boolean) => void) => {
      try {
        const canAccess = await canAccessParcel(parcelId, user.sub, user.role);
        if (!canAccess) {
          ack?.(false);
          return;
        }
        socket.join(`parcel:${parcelId}`);
        ack?.(true);
      } catch {
        ack?.(false);
      }
    });

    socket.on("parcel:leave", (parcelId: string) => {
      socket.leave(`parcel:${parcelId}`);
    });
  });

  return io;
}

async function canAccessParcel(parcelId: string, userId: string, role: string): Promise<boolean> {
  if (role === "ADMIN" || role === "OPERATOR") return true;
  const parcel = await prisma.parcel.findUnique({
    where: { id: parcelId },
    select: { clientUserId: true, assignedDriverId: true },
  });
  if (!parcel) return false;
  return parcel.clientUserId === userId || parcel.assignedDriverId === userId;
}

export function emitParcelMessage(parcelId: string, message: unknown) {
  io?.to(`parcel:${parcelId}`).emit("message:new", message);
}

export function emitParcelStatus(parcelId: string, payload: unknown) {
  io?.to(`parcel:${parcelId}`).emit("parcel:status", payload);
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(`user:${userId}`).emit(event, payload);
}
