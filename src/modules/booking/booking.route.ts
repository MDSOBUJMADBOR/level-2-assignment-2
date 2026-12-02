import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import * as bookingController from "./booking.controller";

const router = Router();

router.use(authenticate);

router.post("/", bookingController.create);
router.get("/", bookingController.list);
router.patch("/:id/cancel", bookingController.cancel);

export default router;
