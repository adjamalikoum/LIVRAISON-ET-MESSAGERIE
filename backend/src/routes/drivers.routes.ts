import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { ACTIVE_LOAD_STATUSES, ZONES } from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import { parcelInclude } from "../services/parcelService";
import { getDriverPerformance } from "../services/analyticsService";
import { serializeParcel, serializeUser } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { getPagination, paginated, toStringParam } from "../utils/http";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const zone = toStringParam(req.query.zone);
    const status = toStringParam(req.query.status);
    const search = toStringParam(req.query.q);

    const drivers = await prisma.user.findMany({
      where: {
        role: "DRIVER",
        ...(zone ? { zone } : {}),
        ...(status ? { status } : {}),
        ...(search
          ? {
              OR: [
                { fullName: { contains: search } },
                { username: { contains: search } },
                { phone: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { fullName: "asc" },
    });

    const ids = drivers.map((driver) => driver.id);
    const grouped = ids.length
      ? await prisma.parcel.groupBy({
          by: ["assignedDriverId", "status"],
          where: { assignedDriverId: { in: ids } },
          _count: { _all: true },
        })
      : [];

    const data = drivers.map((driver) => {
      const rows = grouped.filter((row) => row.assignedDriverId === driver.id);
      const count = (statusValue: string) =>
        rows.find((row) => row.status === statusValue)?._count._all ?? 0;
      const activeLoad = ACTIVE_LOAD_STATUSES.reduce(
        (total, statusValue) => total + count(statusValue),
        0,
      );
      return {
        ...serializeUser(driver),
        activeLoad,
        deliveredTotal: count("LIVRE"),
        failedTotal: count("ECHEC_LIVRAISON") + count("DESTINATAIRE_INJOIGNABLE"),
      };
    });

    res.json({ data, total: data.length });
  }),
);

router.get(
  "/:id/parcels",
  asyncHandler(async (req, res) => {
    const driverId = req.params.id;
    if (req.user!.role === "DRIVER" && req.user!.id !== driverId) {
      throw ApiError.forbidden();
    }
    if (req.user!.role === "CLIENT") throw ApiError.forbidden();

    const pagination = getPagination(req, 20, 100);
    const status = toStringParam(req.query.status);
    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);

    const where = {
      assignedDriverId: driverId,
      ...(status ? { status } : {}),
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    };

    const [parcels, total] = await Promise.all([
      prisma.parcel.findMany({
        where,
        include: parcelInclude,
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.parcel.count({ where }),
    ]);

    res.json(paginated(parcels.map(serializeParcel), total, pagination));
  }),
);

router.get(
  "/:id/performance",
  asyncHandler(async (req, res) => {
    const driverId = req.params.id;
    if (req.user!.role === "DRIVER" && req.user!.id !== driverId) {
      throw ApiError.forbidden();
    }
    if (req.user!.role === "CLIENT") throw ApiError.forbidden();

    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);
    const performance = await getDriverPerformance(from, to);
    const driver = performance.find((row) => row.driverId === driverId);
    if (!driver) throw ApiError.notFound("Livreur introuvable");
    res.json({ performance: driver });
  }),
);

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isOnline: z.boolean().optional(),
  zone: z.enum(ZONES).optional(),
});

router.patch(
  "/:id/location",
  asyncHandler(async (req, res) => {
    const driverId = req.params.id;
    if (req.user!.role === "DRIVER" && req.user!.id !== driverId) {
      throw ApiError.forbidden();
    }
    if (req.user!.role === "CLIENT") throw ApiError.forbidden();

    const data = locationSchema.parse(req.body);
    const driver = await prisma.user.findUnique({ where: { id: driverId } });
    if (!driver || driver.role !== "DRIVER") throw ApiError.notFound("Livreur introuvable");

    const updated = await prisma.user.update({
      where: { id: driverId },
      data: {
        currentLat: data.lat,
        currentLng: data.lng,
        ...(data.isOnline !== undefined ? { isOnline: data.isOnline } : {}),
        ...(data.zone ? { zone: data.zone } : {}),
      },
    });

    res.json({ user: serializeUser(updated) });
  }),
);

export default router;
