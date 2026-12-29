import { devices } from "playwright";

export const phone = { viewport: { width: 412, height: 915 }, deviceScaleFactor: devices["Pixel 7"].deviceScaleFactor, isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent };

export const phoneThrottling = { cpu: 6, latency: 150, down: (1.6 * 1e6) / 8, up: (750 * 1e3) / 8 };

export async function throttle(cdp, throttling) {
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: throttling.latency, downloadThroughput: throttling.down, uploadThroughput: throttling.up });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttling.cpu });
}
