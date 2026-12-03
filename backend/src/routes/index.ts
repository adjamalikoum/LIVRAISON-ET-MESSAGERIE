import { Router } from "express";
import authRoutes from "./auth.routes";
import usersRoutes from "./users.routes";
import driversRoutes from "./drivers.routes";
import parcelsRoutes from "./parcels.routes";
import chatRoutes from "./chat.routes";
import trackingRoutes from "./tracking.routes";
import pricingRoutes from "./pricing.routes";
import dashboardRoutes from "./dashboard.routes";
import notificationsRoutes from "./notifications.routes";
import syncRoutes from "./sync.routes";
import uploadsRoutes from "./uploads.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/drivers", driversRoutes);
router.use("/parcels", parcelsRoutes);
router.use("/parcels", chatRoutes);
router.use("/tracking", trackingRoutes);
router.use("/pricing", pricingRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/notifications", notificationsRoutes);
router.use("/sync", syncRoutes);
router.use("/uploads", uploadsRoutes);

export default router;
