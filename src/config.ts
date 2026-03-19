import fs from "fs";
import path from "path";
import { AppConfig, AppConfigSchema } from "./types";

const CONFIG_PATH = process.env.CONFIG_PATH || path.join(process.cwd(), "config.json");

let _config: AppConfig = AppConfigSchema.parse({});

export function getConfig(): AppConfig {
  return _config;
}

export function loadConfig(): AppConfig {
  // Apply env var overrides via a partial object
  const envOverrides: Record<string, unknown> = {};

  if (process.env.PORT) {
    envOverrides.port = parseInt(process.env.PORT, 10);
  }

  const emulatorOverrides: Record<string, unknown> = {};
  if (process.env.EMULATOR_DEVICE) emulatorOverrides.device = process.env.EMULATOR_DEVICE;
  if (process.env.ANDROID_VERSION) emulatorOverrides.version = process.env.ANDROID_VERSION;
  if (Object.keys(emulatorOverrides).length > 0) envOverrides.emulator = emulatorOverrides;

  const appiumOverrides: Record<string, unknown> = {};
  if (process.env.APPIUM_HOST) appiumOverrides.host = process.env.APPIUM_HOST;
  if (process.env.APPIUM_PORT) appiumOverrides.port = parseInt(process.env.APPIUM_PORT, 10);
  if (Object.keys(appiumOverrides).length > 0) envOverrides.appium = appiumOverrides;

  if (!fs.existsSync(CONFIG_PATH)) {
    console.log(`Config file not found at ${CONFIG_PATH}, using defaults`);
    _config = AppConfigSchema.parse(envOverrides);
    return _config;
  }

  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    // Deep merge env overrides on top of file config
    const merged = {
      ...parsed,
      ...envOverrides,
      emulator: { ...(parsed.emulator || {}), ...(emulatorOverrides) },
      appium: { ...(parsed.appium || {}), ...(appiumOverrides) },
    };
    _config = AppConfigSchema.parse(merged);
    console.log(`Config loaded from ${CONFIG_PATH}`);
    return _config;
  } catch (err) {
    console.error("Failed to load config:", err);
    throw err;
  }
}

export function saveConfig(config: AppConfig): void {
  _config = config;
  const dir = path.dirname(CONFIG_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
  console.log(`Config saved to ${CONFIG_PATH}`);
}

export function updateConfig(partial: Partial<AppConfig>): AppConfig {
  const updated = AppConfigSchema.parse({ ..._config, ...partial });
  saveConfig(updated);
  return updated;
}
