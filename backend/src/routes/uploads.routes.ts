import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { env } from "../config/env";
import { authenticate } from "../middleware/auth";
import { ApiError } from "../utils/errors";
import { randomFileName } from "../utils/ids";

const router = Router();

export const uploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR);
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (_req, file, callback) => callback(null, randomFileName(file.originalname)),
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.mimetype)) {
      callback(new ApiError(400, "Seules les images PNG, JPEG, WEBP ou GIF sont acceptees"));
      return;
    }
    callback(null, true);
  },
});

router.post("/", authenticate, upload.single("file"), (req, res, next) => {
  try {
    if (!req.file) throw ApiError.badRequest("Aucun fichier recu (champ 'file')");
    res.status(201).json({
      url: `${env.PUBLIC_BASE_URL.replace(/\/$/, "")}/uploads/${req.file.filename}`,
      filename: req.file.filename,
      size: req.file.size,
      mimetype: req.file.mimetype,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
