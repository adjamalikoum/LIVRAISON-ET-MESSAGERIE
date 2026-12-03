import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db/prisma";
import {
  CLIENT_TYPES,
  DRIVER_CONTRACT_TYPES,
  ZONES,
  type Role,
} from "../domain/constants";
import { authenticate } from "../middleware/auth";
import { serializeUser } from "../serializers";
import { asyncHandler, ApiError } from "../utils/errors";
import { signToken } from "../utils/jwt";
import { hashPassword, verifyPassword } from "../utils/password";

const router = Router();

const passwordSchema = z.string().min(4, "Le mot de passe doit contenir au moins 4 caracteres");

const clientRegisterSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: passwordSchema,
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  email: z.string().email().optional(),
  clientType: z.enum(CLIENT_TYPES),
  companyName: z.string().max(120).optional(),
});

const driverRegisterSchema = z.object({
  username: z.string().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  password: passwordSchema,
  fullName: z.string().min(2).max(120),
  phone: z.string().min(6).max(30),
  email: z.string().email().optional(),
  driverContractType: z.enum(DRIVER_CONTRACT_TYPES),
  vehicleType: z.string().min(2).max(60),
  vehiclePlate: z.string().max(30).optional(),
  zone: z.enum(ZONES).optional(),
  licenseNumber: z.string().max(60).optional(),
});

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post(
  "/register/client",
  asyncHandler(async (req, res) => {
    const data = clientRegisterSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { username: data.username } });
    if (existing) throw ApiError.conflict("Ce nom d'utilisateur est deja pris");

    const user = await prisma.user.create({
      data: {
        username: data.username,
        passwordHash: hashPassword(data.password),
        fullName: data.fullName,
        phone: data.phone,
        email: data.email,
        role: "CLIENT",
        status: "ACTIVE",
        clientType: data.clientType,
        companyName: data.companyName,
      },
    });

    const token = signToken({
      sub: user.id,
      username: user.username,
      role: user.role as Role,
    });

    res.status(201).json({ token, user: serializeUser(user) });
  }),
);

router.post(
  "/register/driver",
  asyncHandler(async (req, res) => {
    const data = driverRegisterSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { username: data.username } });
    if (existing) throw ApiError.conflict("Ce nom d'utilisateur est deja pris");

    const user = await prisma.user.create({
      data: {
        username: data.username,
        passwordHash: hashPassword(data.password),
        fullName: data.fullName,
        phone: data.phone,
        email: data.email,
        role: "DRIVER",
        status: "PENDING",
        driverContractType: data.driverContractType,
        vehicleType: data.vehicleType,
        vehiclePlate: data.vehiclePlate,
        zone: data.zone,
        licenseNumber: data.licenseNumber,
      },
    });

    res.status(201).json({
      user: serializeUser(user),
      message:
        "Inscription enregistree. Le profil doit etre valide par un administrateur avant activation.",
    });
  }),
);

router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const data = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { username: data.username } });
    if (!user || !verifyPassword(data.password, user.passwordHash)) {
      throw ApiError.unauthorized("Identifiant ou mot de passe incorrect");
    }
    if (user.status === "SUSPENDED") {
      throw ApiError.forbidden("Ce compte est suspendu");
    }

    const token = signToken({
      sub: user.id,
      username: user.username,
      role: user.role as Role,
    });

    res.json({ token, user: serializeUser(user) });
  }),
);

router.get(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw ApiError.notFound("Compte introuvable");
    res.json({ user: serializeUser(user) });
  }),
);

const updateMeSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  phone: z.string().min(6).max(30).optional(),
  email: z.string().email().optional(),
  vehicleType: z.string().max(60).optional(),
  vehiclePlate: z.string().max(30).optional(),
  zone: z.enum(ZONES).optional(),
  isOnline: z.boolean().optional(),
  currentLat: z.number().min(-90).max(90).optional(),
  currentLng: z.number().min(-180).max(180).optional(),
});

router.patch(
  "/me",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = updateMeSchema.parse(req.body);
    const user = await prisma.user.update({ where: { id: req.user!.id }, data });
    res.json({ user: serializeUser(user) });
  }),
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

router.post(
  "/password",
  authenticate,
  asyncHandler(async (req, res) => {
    const data = changePasswordSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw ApiError.notFound("Compte introuvable");
    if (!verifyPassword(data.currentPassword, user.passwordHash)) {
      throw ApiError.badRequest("Mot de passe actuel incorrect");
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(data.newPassword) },
    });
    res.json({ message: "Mot de passe mis a jour" });
  }),
);

export default router;
