import { Router } from "express";
import { prisma } from "../db/prisma";
import { authenticate, authorize } from "../middleware/auth";
import {
  getDailySeries,
  getDailySummary,
  getDriverPerformance,
  getZoneBreakdown,
} from "../services/analyticsService";
import { asyncHandler } from "../utils/errors";
import { toCsv } from "../utils/csv";
import { toStringParam } from "../utils/http";

const router = Router();
router.use(authenticate, authorize("ADMIN", "OPERATOR"));

router.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const date = toStringParam(req.query.date);
    res.json(await getDailySummary(date));
  }),
);

router.get(
  "/drivers",
  asyncHandler(async (req, res) => {
    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);
    res.json({ data: await getDriverPerformance(from, to) });
  }),
);

router.get(
  "/series",
  asyncHandler(async (req, res) => {
    const days = Number.parseInt(String(req.query.days ?? "14"), 10) || 14;
    res.json({ data: await getDailySeries(days) });
  }),
);

router.get(
  "/zones",
  asyncHandler(async (_req, res) => {
    res.json({ data: await getZoneBreakdown() });
  }),
);

router.get(
  "/reports/parcels.csv",
  asyncHandler(async (req, res) => {
    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);
    const status = toStringParam(req.query.status);
    const zone = toStringParam(req.query.zone);

    const parcels = await prisma.parcel.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(zone ? { zone } : {}),
        ...(from || to
          ? {
              createdAt: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      include: { assignedDriver: { select: { fullName: true } } },
      orderBy: { createdAt: "desc" },
    });

    const csv = toCsv(
      parcels.map((parcel) => ({
        trackingCode: parcel.trackingCode,
        statut: parcel.status,
        type: parcel.type,
        zone: parcel.zone,
        vitesse: parcel.speed,
        poidsKg: parcel.weightKg,
        prixFcfa: parcel.priceFcfa,
        paiement: parcel.paymentMethod,
        paye: parcel.isPaid ? "oui" : "non",
        expediteur: parcel.senderName,
        expediteurTel: parcel.senderPhone,
        destinataire: parcel.recipientName,
        destinataireTel: parcel.recipientPhone,
        commune: parcel.recipientCommune,
        livreur: parcel.assignedDriver?.fullName ?? "",
        creeLe: parcel.createdAt.toISOString(),
        livreLe: parcel.deliveredAt?.toISOString() ?? "",
      })),
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="colis.csv"');
    res.send(`\uFEFF${csv}`);
  }),
);

router.get(
  "/reports/drivers.csv",
  asyncHandler(async (req, res) => {
    const from = toStringParam(req.query.from);
    const to = toStringParam(req.query.to);
    const rows = await getDriverPerformance(from, to);

    const csv = toCsv(
      rows.map((row) => ({
        livreur: row.driverName,
        zone: row.zone ?? "",
        statut: row.status,
        note: row.rating,
        livraisons: row.delivered,
        echecs: row.failed,
        retours: row.returned,
        enCours: row.active,
        tauxReussite: `${row.successRate}%`,
        chiffreAffairesFcfa: row.revenueFcfa,
      })),
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="livreurs.csv"');
    res.send(`\uFEFF${csv}`);
  }),
);

export default router;
