import { Router } from "express";
import { prisma } from "../db/prisma";
import { parcelInclude } from "../services/parcelService";
import { serializePublicTracking } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";

const router = Router();

router.get(
  "/:code",
  asyncHandler(async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const parcel = await prisma.parcel.findUnique({
      where: { trackingCode: code },
      include: parcelInclude,
    });
    if (!parcel) throw ApiError.notFound("Aucun colis ne correspond a ce numero de suivi");
    res.json({ tracking: serializePublicTracking(parcel) });
  }),
);

export default router;
