import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import { authenticate } from "../middleware/auth";
import { emitParcelMessage } from "../realtime/io";
import { assertParcelAccess } from "../services/parcelService";
import { serializeMessage } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { getPagination, paginated } from "../utils/http";

const router = Router();
router.use(authenticate);

async function loadParcelForChat(parcelId: string) {
  const parcel = await prisma.parcel.findUnique({
    where: { id: parcelId },
    select: {
      id: true,
      trackingCode: true,
      clientUserId: true,
      assignedDriverId: true,
    },
  });
  if (!parcel) throw ApiError.notFound("Colis introuvable");
  return parcel;
}

router.get(
  "/:parcelId/messages",
  asyncHandler(async (req, res) => {
    const parcel = await loadParcelForChat(req.params.parcelId);
    assertParcelAccess(parcel, req.user!);

    const pagination = getPagination(req, 50, 200);
    const [messages, total] = await Promise.all([
      prisma.chatMessage.findMany({
        where: { parcelId: parcel.id },
        orderBy: { createdAt: "asc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.chatMessage.count({ where: { parcelId: parcel.id } }),
    ]);

    res.json(paginated(messages.map(serializeMessage), total, pagination));
  }),
);

const messageSchema = z.object({ body: z.string().min(1).max(2000) });

router.post(
  "/:parcelId/messages",
  asyncHandler(async (req, res) => {
    const parcel = await loadParcelForChat(req.params.parcelId);
    assertParcelAccess(parcel, req.user!);
    const data = messageSchema.parse(req.body);
    if (req.user!.role === "CLIENT" && parcel.clientUserId !== req.user!.id) {
      throw ApiError.forbidden();
    }

    const message = await prisma.chatMessage.create({
      data: {
        parcelId: parcel.id,
        senderId: req.user!.id,
        senderName: req.user!.fullName,
        senderRole: req.user!.role,
        body: data.body,
      },
    });

    const payload = serializeMessage(message);
    emitParcelMessage(parcel.id, payload);
    res.status(201).json({ message: payload });
  }),
);

router.post(
  "/:parcelId/messages/read",
  asyncHandler(async (req, res) => {
    const parcel = await loadParcelForChat(req.params.parcelId);
    assertParcelAccess(parcel, req.user!);

    const result = await prisma.chatMessage.updateMany({
      where: { parcelId: parcel.id, senderId: { not: req.user!.id }, readAt: null },
      data: { readAt: new Date() },
    });

    res.json({ updated: result.count });
  }),
);

export default router;
