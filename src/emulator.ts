import { exec } from "child_process";
import { promisify } from "util";
import { DeviceInfo } from "./types";

const execAsync = promisify(exec);

export class EmulatorManager {
  private booted = false;

  async waitForReady(timeoutMs = 120000): Promise<void> {
    const start = Date.now();
    console.log(`Waiting for emulator to boot (timeout: ${timeoutMs / 1000}s)...`);

    while (Date.now() - start < timeoutMs) {
      if (await this.isBooted()) {
        this.booted = true;
        console.log(`Emulator booted in ${((Date.now() - start) / 1000).toFixed(1)}s`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    throw new Error(`Emulator did not boot within ${timeoutMs / 1000}s`);
  }

  async isBooted(): Promise<boolean> {
    try {
      const { stdout } = await execAsync("adb shell getprop sys.boot_completed", { timeout: 5000 });
      const result = stdout.trim() === "1";
      if (result) this.booted = true;
      return result;
    } catch {
      return false;
    }
  }

  isReady(): boolean {
    return this.booted;
  }

  async getDeviceInfo(): Promise<DeviceInfo> {
    try {
      const [modelResult, versionResult, sizeResult] = await Promise.all([
        execAsync("adb shell getprop ro.product.model", { timeout: 5000 }),
        execAsync("adb shell getprop ro.build.version.release", { timeout: 5000 }),
        execAsync("adb shell wm size", { timeout: 5000 }),
      ]);

      const screenSize = sizeResult.stdout.trim().replace("Physical size: ", "");

      return {
        model: modelResult.stdout.trim(),
        version: versionResult.stdout.trim(),
        screenSize,
      };
    } catch {
      return { model: "unknown", version: "unknown", screenSize: "unknown" };
    }
  }
}
