import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { NOTIFICATION_CHANNELS } from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import { assertParcelAccess } from "../services/parcelService";
import { logNotification } from "../services/notificationService";
import { serializeNotification } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { getPagination, paginated, toStringParam } from "../utils/http";

const router = Router();
router.use(authenticate);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const parcelId = toStringParam(req.query.parcelId);
    const channel = toStringParam(req.query.channel);
    const pagination = getPagination(req, 50, 200);

    if (parcelId) {
      const parcel = await prisma.parcel.findUnique({
        where: { id: parcelId },
        select: { clientUserId: true, assignedDriverId: true },
      });
      if (!parcel) throw ApiError.notFound("Colis introuvable");
      assertParcelAccess(parcel, req.user!);
    } else if (req.user!.role !== "ADMIN" && req.user!.role !== "OPERATOR") {
      throw ApiError.forbidden("Precisez un colis pour consulter les notifications");
    }

    const where = {
      ...(parcelId ? { parcelId } : {}),
      ...(channel ? { channel } : {}),
    };

    const [notifications, total] = await Promise.all([
      prisma.notificationLog.findMany({
        where,
        orderBy: { sentAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.notificationLog.count({ where }),
    ]);

    res.json(paginated(notifications.map(serializeNotification), total, pagination));
  }),
);

const sendSchema = z.object({
  parcelId: z.string().optional(),
  channel: z.enum(NOTIFICATION_CHANNELS).default("WHATSAPP"),
  recipientPhone: z.string().min(6).max(30).optional(),
  message: z.string().min(1).max(1000),
});

router.post(
  "/send",
  authorize("ADMIN", "OPERATOR"),
  asyncHandler(async (req, res) => {
    const data = sendSchema.parse(req.body);

    let parcel = null;
    let recipientPhone = data.recipientPhone;

    if (data.parcelId) {
      parcel = await prisma.parcel.findUnique({ where: { id: data.parcelId } });
      if (!parcel) throw ApiError.notFound("Colis introuvable");
      recipientPhone = recipientPhone ?? parcel.recipientPhone;
    }

    if (!recipientPhone) {
      throw ApiError.badRequest("Le numero du destinataire est obligatoire");
    }

    const notification = await logNotification(
      parcel,
      data.channel,
      recipientPhone,
      data.message,
    );

    res.status(201).json({ notification: serializeNotification(notification) });
  }),
);

export default router;
