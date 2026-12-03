import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../utils/errors";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({ error: { message: "Route introuvable" } });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof ApiError) {
    res.status(error.status).json({
      error: { message: error.message, details: error.details },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        message: "Donnees invalides",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  const prismaError = error as { code?: string; meta?: unknown };
  if (prismaError?.code === "P2002") {
    res.status(409).json({
      error: { message: "Cette valeur existe deja", details: prismaError.meta },
    });
    return;
  }
  if (prismaError?.code === "P2025") {
    res.status(404).json({ error: { message: "Ressource introuvable" } });
    return;
  }

  console.error("[API] Erreur non geree :", error);
  res.status(500).json({ error: { message: "Erreur interne du serveur" } });
}
