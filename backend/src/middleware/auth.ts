import type { NextFunction, Request, Response } from "express";
import { prisma } from "../db/prisma";
import type { Role } from "../domain/constants";
import { ApiError } from "../utils/errors";
import { verifyToken } from "../utils/jwt";

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractBearer(req);
    if (!token) throw ApiError.unauthorized();

    let payload;
    try {
      payload = verifyToken(token);
    } catch {
      throw ApiError.unauthorized("Jeton invalide ou expire");
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, fullName: true, role: true, status: true },
    });

    if (!user) throw ApiError.unauthorized("Compte introuvable");
    if (user.status === "SUSPENDED") throw ApiError.forbidden("Compte suspendu");

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role as Role,
      status: user.status,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function authorize(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden("Droits insuffisants pour cette action"));
    }
    next();
  };
}

export function isStaff(role: Role): boolean {
  return role === "ADMIN" || role === "OPERATOR";
}
