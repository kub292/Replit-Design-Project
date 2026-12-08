import { Router, type IRouter } from "express";
import healthRouter from "./health";
import cameraHealthRouter from "./camera-health";

const router: IRouter = Router();

router.use(healthRouter);
router.use(cameraHealthRouter);

export default router;
