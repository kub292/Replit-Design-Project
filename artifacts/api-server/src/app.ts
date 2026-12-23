import fs from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

const staticDir = process.env["STATIC_DIR"] ? path.resolve(process.env["STATIC_DIR"]) : null;
if (staticDir && fs.existsSync(staticDir)) {
  const rawBasePath = process.env["BASE_PATH"] || "/camera-health-dashboard/";
  const normalizedBase = `/${rawBasePath.replace(/^\/+|\/+$/g, "")}`;
  const indexHtml = path.join(staticDir, "index.html");

  if (normalizedBase !== "/") {
    app.get("/", (_req, res) => {
      res.redirect(`${normalizedBase}/`);
    });
  }

  app.use(normalizedBase, express.static(staticDir));
  app.get(`${normalizedBase}/{*splat}`, (_req, res) => {
    res.sendFile(indexHtml);
  });
}

export default app;
