import express, { Request, Response, NextFunction } from "express";
import path from "path";
import { z } from "zod";
import { getConfig, updateConfig } from "./config";
import { MCPServer } from "./mcp-server";
import { AppiumClient } from "./appium-client";
import { EmulatorManager } from "./emulator";

export function createApp(
  mcpServer: MCPServer,
  appiumClient: AppiumClient,
  emulatorManager: EmulatorManager
): express.Application {
  const app = express();

  // Mount MCP router BEFORE express.json() — it handles its own body parsing
  app.use("/mcp", mcpServer.createRouter());

  app.use(express.json());

  // Serve static web UI
  const webDir = path.join(__dirname, "..", "web");
  app.use(express.static(webDir));

  // ── Status & Info ──────────────────────────────────────────────────────

  app.get("/api/status", async (_req: Request, res: Response) => {
    try {
      const emulatorReady = emulatorManager.isReady();
      const session = appiumClient.getStatus();
      let deviceInfo = null;
      if (emulatorReady) {
        try {
          deviceInfo = await emulatorManager.getDeviceInfo();
        } catch {
          // device info unavailable
        }
      }
      res.json({
        emulator: { ready: emulatorReady },
        session,
        device: deviceInfo,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.get("/api/config", (_req: Request, res: Response) => {
    res.json(getConfig());
  });

  app.put("/api/config", (req: Request, res: Response) => {
    try {
      const updated = updateConfig(req.body);
      res.json(updated);
    } catch (err) {
      if (err instanceof z.ZodError) {
        res.status(400).json({ error: err.errors });
      } else {
        res.status(500).json({ error: String(err) });
      }
    }
  });

  // ── Session Management ─────────────────────────────────────────────────

  app.post("/api/session", async (_req: Request, res: Response) => {
    try {
      const sessionId = await appiumClient.createSession();
      res.json({ sessionId });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.delete("/api/session", async (_req: Request, res: Response) => {
    try {
      await appiumClient.closeSession();
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/restart", async (_req: Request, res: Response) => {
    try {
      await appiumClient.closeSession();
      const sessionId = await appiumClient.createSession();
      res.json({ ok: true, sessionId });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // ── MCP Server Info ────────────────────────────────────────────────────

  app.get("/api/mcp-server-info", (_req: Request, res: Response) => {
    const config = getConfig();
    const baseUrl = `http://${config.hostname}:${config.port}/mcp`;
    const tools = mcpServer.getToolDefinitions().map((t) => ({
      name: t.name,
      description: t.description,
    }));
    res.json({
      httpUrl: baseUrl,
      tools,
      claudeConfig: {
        mcpServers: {
          "appium-mcp": {
            url: baseUrl,
          },
        },
      },
    });
  });

  // Fallback: serve index.html for any non-API route
  app.get("*", (req: Request, res: Response) => {
    if (!req.path.startsWith("/api")) {
      res.sendFile(path.join(webDir, "index.html"));
    } else {
      res.status(404).json({ error: "Not found" });
    }
  });

  // Error handler
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: err.message });
  });

  return app;
}
