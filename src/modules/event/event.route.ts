import { Router } from "express";
import { authenticate, requireRole } from "../../middleware/auth.middleware";
import * as eventController from "./event.controller";

const router = Router();

router.get("/", eventController.list);
router.get("/:id", eventController.getOne);

router.post("/", authenticate, requireRole("organizer"), eventController.create);
router.patch("/:id", authenticate, eventController.update);
router.delete("/:id", authenticate, eventController.remove);

export default router;
