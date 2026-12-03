import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import {
  FAILURE_REASONS,
  PARCEL_STATUSES,
  PROOF_METHODS,
} from "../domain/constants";
import { authenticate, authorize } from "../middleware/auth";
import { changeStatus, recordAttempt, recordProof } from "../services/parcelService";
import { asyncHandler } from "../utils/errors";

const router = Router();
router.use(authenticate, authorize("DRIVER", "OPERATOR", "ADMIN"));

const gpsSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().max(120).optional(),
});

const statusOperation = z.object({
  type: z.literal("STATUS"),
  id: z.string().optional(),
  parcelId: z.string().min(1),
  status: z.enum(PARCEL_STATUSES),
  note: z.string().max(500).optional(),
  gps: gpsSchema.optional(),
  clientTimestamp: z.string().optional(),
});

const proofOperation = z.object({
  type: z.literal("PROOF"),
  id: z.string().optional(),
  parcelId: z.string().min(1),
  method: z.enum(PROOF_METHODS),
  signatureDataUrl: z.string().max(2_000_000).optional(),
  photoUrl: z.string().max(2048).optional(),
  photoDataUrl: z.string().max(8_000_000).optional(),
  confirmationCode: z.string().max(20).optional(),
  recipientSignedName: z.string().max(120).optional(),
  gps: gpsSchema.optional(),
  notes: z.string().max(500).optional(),
});

const attemptOperation = z.object({
  type: z.literal("ATTEMPT"),
  id: z.string().optional(),
  parcelId: z.string().min(1),
  reason: z.enum(FAILURE_REASONS),
  reasonDetail: z.string().max(500).optional(),
  photoUrl: z.string().max(2048).optional(),
  photoDataUrl: z.string().max(8_000_000).optional(),
  gps: gpsSchema.optional(),
});

const operationSchema = z.discriminatedUnion("type", [
  statusOperation,
  proofOperation,
  attemptOperation,
]);

const syncSchema = z.object({
  operations: z.array(operationSchema).min(1).max(200),
});

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const { operations } = syncSchema.parse(req.body);
    const actor = req.user!;
    const results: Array<{
      id?: string;
      type: string;
      ok: boolean;
      alreadyApplied?: boolean;
      error?: string;
    }> = [];

    for (const operation of operations) {
      try {
        if (operation.type === "STATUS") {
          if (operation.id) {
            const existing = await prisma.statusEvent.findUnique({
              where: { id: operation.id },
            });
            if (existing) {
              results.push({
                id: operation.id,
                type: operation.type,
                ok: true,
                alreadyApplied: true,
              });
              continue;
            }
          }
          await changeStatus(operation.parcelId, operation.status, actor, {
            note: operation.note,
            gps: operation.gps,
            timestamp: operation.clientTimestamp,
            synced: false,
            eventId: operation.id,
          });
        } else if (operation.type === "PROOF") {
          await recordProof(operation.parcelId, actor, operation);
        } else {
          if (operation.id) {
            const existing = await prisma.attemptProof.findUnique({
              where: { id: operation.id },
            });
            if (existing) {
              results.push({
                id: operation.id,
                type: operation.type,
                ok: true,
                alreadyApplied: true,
              });
              continue;
            }
          }
          await recordAttempt(operation.parcelId, actor, operation);
        }

        results.push({ id: operation.id, type: operation.type, ok: true });
      } catch (error) {
        results.push({
          id: operation.id,
          type: operation.type,
          ok: false,
          error: error instanceof Error ? error.message : "Erreur inconnue",
        });
      }
    }

    res.json({
      serverTime: new Date().toISOString(),
      results,
      successCount: results.filter((result) => result.ok).length,
      failureCount: results.filter((result) => !result.ok).length,
    });
  }),
);

export default router;
