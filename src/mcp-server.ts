import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import express, { Request, Response, Router } from "express";
import { AppiumClient } from "./appium-client";

const TOOL_DEFINITIONS = [
  {
    name: "screenshot",
    description: "Take a screenshot of the current Android screen. Returns an image for visual analysis.",
    inputSchema: {
      type: "object" as const,
      properties: {},
    },
  },
  {
    name: "tap",
    description: "Tap on an element by selector or x,y coordinates",
    inputSchema: {
      type: "object" as const,
      properties: {
        selector: { type: "string", description: "Element selector value" },
        strategy: { type: "string", enum: ["id", "text", "text_contains", "accessibility_id", "xpath", "class"], description: "Selector strategy" },
        x: { type: "number", description: "X coordinate for tap" },
        y: { type: "number", description: "Y coordinate for tap" },
      },
    },
  },
  {
    name: "type_text",
    description: "Type text into an element or the currently focused element",
    inputSchema: {
      type: "object" as const,
      properties: {
        text: { type: "string", description: "Text to type" },
        selector: { type: "string", description: "Element selector value" },
        strategy: { type: "string", enum: ["id", "text", "text_contains", "accessibility_id", "xpath", "class"], description: "Selector strategy" },
      },
      required: ["text"],
    },
  },
  {
    name: "swipe",
    description: "Swipe from one point to another on the screen",
    inputSchema: {
      type: "object" as const,
      properties: {
        startX: { type: "number", description: "Start X coordinate" },
        startY: { type: "number", description: "Start Y coordinate" },
        endX: { type: "number", description: "End X coordinate" },
        endY: { type: "number", description: "End Y coordinate" },
        duration: { type: "number", description: "Swipe duration in ms (default 800)" },
      },
      required: ["startX", "startY", "endX", "endY"],
    },
  },
  {
    name: "press_key",
    description: "Press a hardware/system key (home, back, recent, enter, delete, volume_up, volume_down, power)",
    inputSchema: {
      type: "object" as const,
      properties: {
        key: { type: "string", enum: ["home", "back", "recent", "enter", "delete", "volume_up", "volume_down", "power"], description: "Key to press" },
      },
      required: ["key"],
    },
  },
  {
    name: "scroll",
    description: "Scroll the screen in a direction",
    inputSchema: {
      type: "object" as const,
      properties: {
        direction: { type: "string", enum: ["up", "down", "left", "right"], description: "Scroll direction" },
        amount: { type: "number", description: "Scroll amount as fraction of screen (default 0.5)" },
      },
      required: ["direction"],
    },
  },
  {
    name: "find_element",
    description: "Find an element on the screen and return its properties (text, bounds, enabled, displayed)",
    inputSchema: {
      type: "object" as const,
      properties: {
        selector: { type: "string", description: "Element selector value" },
        strategy: { type: "string", enum: ["id", "text", "text_contains", "accessibility_id", "xpath", "class"], description: "Selector strategy" },
      },
      required: ["selector", "strategy"],
    },
  },
  {
    name: "get_page_source",
    description: "Get the current screen's UI hierarchy as XML",
    inputSchema: {
      type: "object" as const,
      properties: {},
    },
  },
  {
    name: "open_url",
    description: "Open a URL in the default browser (Chrome)",
    inputSchema: {
      type: "object" as const,
      properties: {
        url: { type: "string", description: "URL to open (e.g. https://example.com)" },
      },
      required: ["url"],
    },
  },
  {
    name: "launch_app",
    description: "Launch an Android application by package name",
    inputSchema: {
      type: "object" as const,
      properties: {
        package: { type: "string", description: "Android package name (e.g. com.android.settings)" },
        activity: { type: "string", description: "Optional activity name to launch" },
      },
      required: ["package"],
    },
  },
  {
    name: "install_app",
    description: "Install an APK file on the emulator",
    inputSchema: {
      type: "object" as const,
      properties: {
        path: { type: "string", description: "Path to the APK file" },
      },
      required: ["path"],
    },
  },
  {
    name: "close_app",
    description: "Close/terminate a running application",
    inputSchema: {
      type: "object" as const,
      properties: {
        package: { type: "string", description: "Android package name to close" },
      },
      required: ["package"],
    },
  },
  {
    name: "list_apps",
    description: "List all installed packages on the device",
    inputSchema: {
      type: "object" as const,
      properties: {},
    },
  },
  {
    name: "create_session",
    description: "Create a new Appium session with optional capabilities",
    inputSchema: {
      type: "object" as const,
      properties: {
        capabilities: { type: "object", description: "Additional WebDriver capabilities" },
      },
    },
  },
  {
    name: "close_session",
    description: "Close the current Appium session",
    inputSchema: {
      type: "object" as const,
      properties: {},
    },
  },
];

export class MCPServer {
  private appiumClient: AppiumClient;

  constructor(appiumClient: AppiumClient) {
    this.appiumClient = appiumClient;
  }

  private createServer(): Server {
    const server = new Server(
      { name: "appium-mcp", version: "1.0.0" },
      { capabilities: { tools: {} } }
    );
    this.setupHandlers(server);
    return server;
  }

  private setupHandlers(server: Server): void {
    server.setRequestHandler(ListToolsRequestSchema, async () => {
      return { tools: TOOL_DEFINITIONS };
    });

    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      try {
        const result = await this.handleToolCall(name, args ?? {});
        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return {
          content: [{ type: "text" as const, text: `Error: ${message}` }],
          isError: true,
        };
      }
    });
  }

  private async handleToolCall(name: string, args: Record<string, unknown>) {
    switch (name) {
      case "screenshot": {
        const base64 = await this.appiumClient.screenshot();
        return {
          content: [{ type: "image" as const, data: base64, mimeType: "image/png" }],
        };
      }

      case "tap": {
        const result = await this.appiumClient.tap(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "type_text": {
        const result = await this.appiumClient.typeText(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "swipe": {
        const result = await this.appiumClient.swipe(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "press_key": {
        const result = await this.appiumClient.pressKey(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "scroll": {
        const result = await this.appiumClient.scroll(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "find_element": {
        const result = await this.appiumClient.findElement(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
      }

      case "get_page_source": {
        const source = await this.appiumClient.getPageSource();
        return { content: [{ type: "text" as const, text: source }] };
      }

      case "open_url": {
        const result = await this.appiumClient.openUrl(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "launch_app": {
        const result = await this.appiumClient.launchApp(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "install_app": {
        const result = await this.appiumClient.installApp(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "close_app": {
        const result = await this.appiumClient.closeApp(args);
        return { content: [{ type: "text" as const, text: JSON.stringify(result) }] };
      }

      case "list_apps": {
        const apps = await this.appiumClient.listApps();
        return { content: [{ type: "text" as const, text: JSON.stringify(apps) }] };
      }

      case "create_session": {
        const sessionId = await this.appiumClient.createSession(args as Record<string, unknown>);
        return { content: [{ type: "text" as const, text: JSON.stringify({ sessionId }) }] };
      }

      case "close_session": {
        await this.appiumClient.closeSession();
        return { content: [{ type: "text" as const, text: JSON.stringify({ success: true }) }] };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  getToolDefinitions() {
    return TOOL_DEFINITIONS;
  }

  createRouter(): Router {
    const router = Router();

    router.post("/", express.json(), async (req: Request, res: Response) => {
      console.log("MCP HTTP POST request received");
      const server = this.createServer();
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined, // stateless mode
      });
      res.on("close", () => {
        server.close().catch(console.error);
      });
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    });

    return router;
  }

  async stop(): Promise<void> {
    console.log("MCP Server stopped");
  }
}
