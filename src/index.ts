import { loadConfig, getConfig } from "./config";
import { createApp } from "./api";
import { MCPServer } from "./mcp-server";
import { AppiumClient } from "./appium-client";
import { EmulatorManager } from "./emulator";

async function main(): Promise<void> {
  // Load config
  const config = loadConfig();

  // Create components
  const emulatorManager = new EmulatorManager();
  const appiumClient = new AppiumClient();
  const mcpServer = new MCPServer(appiumClient);

  // Start HTTP server (non-blocking — available during emulator boot)
  const app = createApp(mcpServer, appiumClient, emulatorManager);
  const port = config.port;

  const server = app.listen(port, () => {
    console.log(`appium-mcp listening on http://localhost:${port}`);
    console.log(`Web UI: http://localhost:${port}`);
    console.log(`MCP endpoint: http://localhost:${port}/mcp`);
  });

  // Background: wait for emulator + Appium, then auto-create session
  (async () => {
    try {
      await emulatorManager.waitForReady();

      // Wait for Appium server to be reachable
      const appiumUrl = `http://${config.appium.host}:${config.appium.port}/status`;
      console.log("Waiting for Appium server...");
      const appiumStart = Date.now();
      const appiumTimeout = 120000;
      while (Date.now() - appiumStart < appiumTimeout) {
        try {
          const res = await fetch(appiumUrl);
          if (res.ok) {
            console.log(`Appium server ready (${((Date.now() - appiumStart) / 1000).toFixed(1)}s)`);
            break;
          }
        } catch {
          // not ready yet
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }

      if (config.appium.autoCreateSession) {
        console.log("Auto-creating Appium session...");
        const sessionId = await appiumClient.createSession();
        console.log(`Session ready: ${sessionId}`);
      }
    } catch (err) {
      console.error("Background init failed:", err);
    }
  })();

  // Graceful shutdown
  function shutdown(signal: string): void {
    console.log(`\nReceived ${signal}, shutting down...`);
    appiumClient.closeSession().catch(() => {});
    server.close(() => {
      console.log("HTTP server closed");
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
