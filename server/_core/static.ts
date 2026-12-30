import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = process.env.GROCERY_POS_CONTENT_ROOT
    ? path.resolve(process.env.GROCERY_POS_CONTENT_ROOT)
    : path.resolve(process.env.GROCERY_POS_ROOT || process.cwd(), "dist", "public");
  if (!fs.existsSync(distPath)) {
    console.error(`Could not find the build directory: ${distPath}`);
  }
  app.use(express.static(distPath));
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
