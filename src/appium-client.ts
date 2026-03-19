import { getConfig } from "./config";
import { exec } from "child_process";
import { promisify } from "util";
import {
  ElementInfo,
  SessionStatus,
  TapSchema,
  TypeTextSchema,
  SwipeSchema,
  ScrollSchema,
  FindElementSchema,
  LaunchAppSchema,
  InstallAppSchema,
  CloseAppSchema,
  CreateSessionSchema,
  PressKeySchema,
  OpenUrlSchema,
} from "./types";

const execAsync = promisify(exec);

// Key code mapping for Android
const KEY_MAP: Record<string, number> = {
  home: 3,
  back: 4,
  recent: 187,
  enter: 66,
  delete: 67,
  volume_up: 24,
  volume_down: 25,
  power: 26,
};

// Strategy to selector mapping
function buildSelector(strategy: string, selector: string): string {
  switch (strategy) {
    case "id":
      return `android=new UiSelector().resourceId("${selector}")`;
    case "text":
      return `android=new UiSelector().text("${selector}")`;
    case "text_contains":
      return `android=new UiSelector().textContains("${selector}")`;
    case "accessibility_id":
      return `~${selector}`;
    case "xpath":
      return selector;
    case "class":
      return `android=new UiSelector().className("${selector}")`;
    default:
      throw new Error(`Unknown strategy: ${strategy}`);
  }
}

export class AppiumClient {
  private browser: WebdriverIO.Browser | null = null;
  private sessionId: string | null = null;

  private async getBrowser(): Promise<WebdriverIO.Browser> {
    if (!this.browser) {
      await this.createSession();
    }
    return this.browser!;
  }

  private async withSession<T>(fn: (browser: WebdriverIO.Browser) => Promise<T>): Promise<T> {
    try {
      const browser = await this.getBrowser();
      return await fn(browser);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      // Session may have been lost — try recreating once
      if (message.includes("session") || message.includes("Session")) {
        console.log("Session appears lost, recreating...");
        this.browser = null;
        this.sessionId = null;
        const browser = await this.getBrowser();
        return await fn(browser);
      }
      throw err;
    }
  }

  async createSession(opts?: Record<string, unknown>): Promise<string> {
    const config = getConfig();
    const parsed = CreateSessionSchema.parse(opts || {});

    // Dynamic import for ESM compatibility
    const { remote } = await import("webdriverio");

    const capabilities: Record<string, unknown> = {
      platformName: "Android",
      "appium:automationName": "UiAutomator2",
      "appium:deviceName": "emulator-5554",
      "appium:noReset": true,
      "appium:newCommandTimeout": config.appium.sessionTimeout,
      ...(parsed.capabilities || {}),
    };

    this.browser = await remote({
      hostname: config.appium.host,
      port: config.appium.port,
      path: config.appium.basePath || "/",
      capabilities,
      logLevel: "warn",
    });

    this.sessionId = this.browser.sessionId;
    console.log(`Appium session created: ${this.sessionId}`);
    return this.sessionId;
  }

  async closeSession(): Promise<void> {
    if (this.browser) {
      try {
        await this.browser.deleteSession();
      } catch {
        // Session may already be gone
      }
      this.browser = null;
      this.sessionId = null;
      console.log("Appium session closed");
    }
  }

  getStatus(): SessionStatus {
    return {
      active: this.browser !== null,
      sessionId: this.sessionId,
    };
  }

  async screenshot(): Promise<string> {
    return this.withSession(async (browser) => {
      return await browser.takeScreenshot();
    });
  }

  async tap(opts: unknown): Promise<{ success: boolean }> {
    const parsed = TapSchema.parse(opts);

    return this.withSession(async (browser) => {
      if (parsed.selector && parsed.strategy) {
        const sel = buildSelector(parsed.strategy, parsed.selector);
        const element = await browser.$(sel);
        await element.click();
      } else if (parsed.x !== undefined && parsed.y !== undefined) {
        await browser.action("pointer", { parameters: { pointerType: "touch" } })
          .move({ x: parsed.x, y: parsed.y })
          .down({ button: 0 })
          .pause(100)
          .up({ button: 0 })
          .perform();
      } else {
        throw new Error("Either selector+strategy or x+y coordinates are required");
      }
      return { success: true };
    });
  }

  async typeText(opts: unknown): Promise<{ success: boolean }> {
    const parsed = TypeTextSchema.parse(opts);

    return this.withSession(async (browser) => {
      if (parsed.selector && parsed.strategy) {
        const sel = buildSelector(parsed.strategy, parsed.selector);
        const element = await browser.$(sel);
        await element.setValue(parsed.text);
      } else {
        await browser.keys(parsed.text.split(""));
      }
      return { success: true };
    });
  }

  async swipe(opts: unknown): Promise<{ success: boolean }> {
    const parsed = SwipeSchema.parse(opts);

    return this.withSession(async (browser) => {
      await browser.action("pointer", { parameters: { pointerType: "touch" } })
        .move({ x: parsed.startX, y: parsed.startY })
        .down({ button: 0 })
        .pause(100)
        .move({ x: parsed.endX, y: parsed.endY, duration: parsed.duration })
        .up({ button: 0 })
        .perform();
      return { success: true };
    });
  }

  async pressKey(opts: unknown): Promise<{ success: boolean }> {
    const parsed = PressKeySchema.parse(opts);
    const keycode = KEY_MAP[parsed.key];
    if (keycode === undefined) throw new Error(`Unknown key: ${parsed.key}`);

    return this.withSession(async (browser) => {
      await browser.execute("mobile: pressKey", { keycode });
      return { success: true };
    });
  }

  async scroll(opts: unknown): Promise<{ success: boolean }> {
    const parsed = ScrollSchema.parse(opts);

    return this.withSession(async (browser) => {
      const { width, height } = await browser.getWindowRect();
      const centerX = Math.round(width / 2);
      const centerY = Math.round(height / 2);
      const distance = Math.round(height * parsed.amount);

      let startX = centerX, startY = centerY, endX = centerX, endY = centerY;

      switch (parsed.direction) {
        case "up":
          startY = centerY + distance / 2;
          endY = centerY - distance / 2;
          break;
        case "down":
          startY = centerY - distance / 2;
          endY = centerY + distance / 2;
          break;
        case "left":
          startX = centerX + distance / 2;
          endX = centerX - distance / 2;
          break;
        case "right":
          startX = centerX - distance / 2;
          endX = centerX + distance / 2;
          break;
      }

      await browser.action("pointer", { parameters: { pointerType: "touch" } })
        .move({ x: startX, y: startY })
        .down({ button: 0 })
        .pause(100)
        .move({ x: endX, y: endY, duration: 800 })
        .up({ button: 0 })
        .perform();

      return { success: true };
    });
  }

  async findElement(opts: unknown): Promise<ElementInfo> {
    const parsed = FindElementSchema.parse(opts);

    return this.withSession(async (browser) => {
      const sel = buildSelector(parsed.strategy, parsed.selector);
      const element = await browser.$(sel);

      const [text, className, displayed, enabled] = await Promise.all([
        element.getText().catch(() => ""),
        element.getAttribute("className").catch(() => ""),
        element.isDisplayed().catch(() => false),
        element.isEnabled().catch(() => false),
      ]);

      let bounds = null;
      try {
        const location = await element.getLocation();
        const size = await element.getSize();
        bounds = { x: location.x, y: location.y, width: size.width, height: size.height };
      } catch {
        // bounds unavailable
      }

      return {
        elementId: await Promise.resolve(element.elementId),
        text,
        className: className || "",
        resourceId: parsed.strategy === "id" ? parsed.selector : "",
        contentDesc: "",
        enabled,
        displayed,
        bounds,
      };
    });
  }

  async getPageSource(): Promise<string> {
    return this.withSession(async (browser) => {
      return await browser.getPageSource();
    });
  }

  async launchApp(opts: unknown): Promise<{ success: boolean }> {
    const parsed = LaunchAppSchema.parse(opts);

    const activity = parsed.activity
      ? `${parsed.package}/${parsed.activity}`
      : undefined;

    if (activity) {
      await execAsync(`adb shell am start -n ${activity}`, { timeout: 10000 });
    } else {
      await execAsync(
        `adb shell monkey -p ${parsed.package} -c android.intent.category.LAUNCHER 1`,
        { timeout: 10000 }
      );
    }
    return { success: true };
  }

  async openUrl(opts: unknown): Promise<{ success: boolean }> {
    const parsed = OpenUrlSchema.parse(opts);
    await execAsync(
      `adb shell am start -a android.intent.action.VIEW -d '${parsed.url}'`,
      { timeout: 10000 }
    );
    return { success: true };
  }

  async installApp(opts: unknown): Promise<{ success: boolean }> {
    const parsed = InstallAppSchema.parse(opts);

    return this.withSession(async (browser) => {
      await browser.installApp(parsed.path);
      return { success: true };
    });
  }

  async closeApp(opts: unknown): Promise<{ success: boolean }> {
    const parsed = CloseAppSchema.parse(opts);

    return this.withSession(async (browser) => {
      await browser.terminateApp(parsed.package);
      return { success: true };
    });
  }

  async listApps(): Promise<string[]> {
    return this.withSession(async (browser) => {
      const result = await browser.execute("mobile: shell", {
        command: "pm",
        args: ["list", "packages"],
      }) as unknown as string;
      return result
        .split("\n")
        .map((line: string) => line.replace("package:", "").trim())
        .filter((pkg: string) => pkg.length > 0);
    });
  }
}
