import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import {
  CLIENT_TYPES,
  DRIVER_CONTRACT_TYPES,
  ROLES,
  USER_STATUSES,
  ZONES,
} from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import { serializeUser } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { getPagination, paginated, toStringParam } from "../utils/http";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const pagination = getPagination(req, 20, 100);
    const role = toStringParam(req.query.role);
    const status = toStringParam(req.query.status);
    const search = toStringParam(req.query.q);

    const where = {
      ...(role ? { role } : {}),
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search } },
              { fullName: { contains: search } },
              { phone: { contains: search } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.user.count({ where }),
    ]);

    res.json(paginated(users.map(serializeUser), total, pagination));
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    if (req.user!.role !== "ADMIN" && req.user!.role !== "OPERATOR" && req.user!.id !== req.params.id) {
      throw ApiError.forbidden();
    }
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw ApiError.notFound("Utilisateur introuvable");
    res.json({ user: serializeUser(user) });
  }),
);

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(30).optional(),
  email: z.string().email().nullable().optional(),
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  clientType: z.enum(CLIENT_TYPES).nullable().optional(),
  companyName: z.string().max(120).nullable().optional(),
  driverContractType: z.enum(DRIVER_CONTRACT_TYPES).nullable().optional(),
  vehicleType: z.string().max(60).nullable().optional(),
  vehiclePlate: z.string().max(30).nullable().optional(),
  zone: z.enum(ZONES).nullable().optional(),
  licenseNumber: z.string().max(60).nullable().optional(),
  rating: z.number().min(0).max(5).optional(),
  isOnline: z.boolean().optional(),
});

router.patch(
  "/:id",
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const data = updateUserSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!existing) throw ApiError.notFound("Utilisateur introuvable");
    const user = await prisma.user.update({ where: { id: req.params.id }, data });
    res.json({ user: serializeUser(user) });
  }),
);

router.post(
  "/:id/validate-driver",
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user || user.role !== "DRIVER") throw ApiError.notFound("Livreur introuvable");
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE" },
    });
    res.json({ user: serializeUser(updated), message: "Livreur valide" });
  }),
);

router.post(
  "/:id/suspend",
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw ApiError.notFound("Utilisateur introuvable");
    if (user.role === "ADMIN") throw ApiError.badRequest("Un administrateur ne peut etre suspendu");
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { status: "SUSPENDED", isOnline: false },
    });
    res.json({ user: serializeUser(updated), message: "Compte suspendu" });
  }),
);

router.post(
  "/:id/activate",
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw ApiError.notFound("Utilisateur introuvable");
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE" },
    });
    res.json({ user: serializeUser(updated), message: "Compte active" });
  }),
);

router.delete(
  "/:id",
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw ApiError.notFound("Utilisateur introuvable");
    if (user.role === "ADMIN") throw ApiError.badRequest("Un administrateur ne peut etre supprime");
    await prisma.user.delete({ where: { id: user.id } });
    res.status(204).send();
  }),
);

export default router;
