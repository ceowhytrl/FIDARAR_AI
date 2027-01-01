import type { Request, Response } from "express";
import { createApiApp } from "../server/_core/app.js";

// Vercel serverless entry: every /api/* request lands here (see vercel.json
// rewrites). The homepage and demo chat work with no env vars; database,
// live AI and payments turn on when their keys are set in Vercel.
const app = createApiApp();

export default function handler(req: Request, res: Response) {
  app(req, res);
}
