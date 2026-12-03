import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { DELIVERY_SPEEDS, ZONES } from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import { serializePricing } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { computePrice } from "../utils/pricing";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const rules = await prisma.pricingRule.findMany({ orderBy: { zone: "asc" } });
    res.json({ data: rules.map(serializePricing) });
  }),
);

router.get(
  "/quote",
  asyncHandler(async (req, res) => {
    const query = z
      .object({
        zone: z.enum(ZONES),
        weightKg: z.coerce.number().positive(),
        speed: z.enum(DELIVERY_SPEEDS).default("STANDARD"),
      })
      .parse(req.query);

    const rule = await prisma.pricingRule.findUnique({ where: { zone: query.zone } });
    if (!rule) throw ApiError.badRequest(`Aucune grille tarifaire pour la zone ${query.zone}`);

    res.json({
      zone: rule.zone,
      speed: query.speed,
      weightKg: query.weightKg,
      priceFcfa: computePrice(rule, query.weightKg, query.speed),
      rule: serializePricing(rule),
    });
  }),
);

const pricingSchema = z.object({
  label: z.string().min(1).max(80),
  communes: z.string().min(1).max(255),
  standardDelay: z.string().min(1).max(80),
  expressDelay: z.string().min(1).max(80),
  baseFcfa: z.number().int().nonnegative(),
  perKgFcfa: z.number().int().nonnegative(),
  expressSurchargeFcfa: z.number().int().nonnegative(),
});

router.put(
  "/:zone",
  authenticate,
  authorize("ADMIN"),
  asyncHandler(async (req, res) => {
    const zone = z.enum(ZONES).parse(req.params.zone);
    const data = pricingSchema.parse(req.body);
    const rule = await prisma.pricingRule.upsert({
      where: { zone },
      create: { zone, ...data },
      update: data,
    });
    res.json({ rule: serializePricing(rule) });
  }),
);

export default router;
