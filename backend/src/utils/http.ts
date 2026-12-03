import type { Request } from "express";

export interface Pagination {
  page: number;
  limit: number;
  skip: number;
  take: number;
}

export function getPagination(req: Request, defaultLimit = 20, maxLimit = 100): Pagination {
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1);
  const limit = Math.min(
    maxLimit,
    Math.max(1, Number.parseInt(String(req.query.limit ?? defaultLimit), 10) || defaultLimit),
  );
  return { page, limit, skip: (page - 1) * limit, take: limit };
}

export function paginated<T>(items: T[], total: number, pagination: Pagination) {
  return {
    data: items,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / pagination.limit)),
    },
  };
}

export function toStringParam(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value) && typeof value[0] === "string") return value[0].trim();
  return undefined;
}
