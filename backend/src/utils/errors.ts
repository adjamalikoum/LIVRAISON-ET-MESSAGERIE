import type { NextFunction, Request, RequestHandler, Response } from "express";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }

  static badRequest(message = "Requete invalide", details?: unknown) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = "Authentification requise") {
    return new ApiError(401, message);
  }

  static forbidden(message = "Acces refuse") {
    return new ApiError(403, message);
  }

  static notFound(message = "Ressource introuvable") {
    return new ApiError(404, message);
  }

  static conflict(message = "Conflit", details?: unknown) {
    return new ApiError(409, message, details);
  }
}

export const asyncHandler =
  (handler: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
