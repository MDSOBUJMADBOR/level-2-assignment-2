import express, { type Request, type Response } from "express";
import cors from "cors";
import authRoutes from "./modules/auth/auth.route";
import eventRoutes from "./modules/event/event.route";
import bookingRoutes from "./modules/booking/booking.route";
import { errorHandler, notFound } from "./middleware/error.middleware";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "EventHive API is running",
    data: null,
  });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/bookings", bookingRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
