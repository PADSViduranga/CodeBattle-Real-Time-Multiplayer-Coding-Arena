import { Router } from "express";
import { requireAdmin } from "../auth/guards";

export const adminRouter = Router();
adminRouter.use(requireAdmin);

adminRouter.get("/ping", (_req, res) => {
  res.json({ ok: true, admin: (res.locals.user as { username: string }).username });
});
