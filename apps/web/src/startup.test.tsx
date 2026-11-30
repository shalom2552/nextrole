import { readFileSync } from "node:fs";
import { afterEach, beforeAll, beforeEach, expect, test } from "vitest";

const startupScript = readFileSync(`${import.meta.dirname}/../public/startup.js`, "utf8");
const screen = () => document.getElementById("startup-failed");
let root: HTMLElement;

beforeAll(() => {
  new Function(startupScript)();
});

beforeEach(() => {
  root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
});

afterEach(() => {
  screen()?.remove();
  root.remove();
});

const mount = async () => {
  root.append(document.createElement("main"));
  await new Promise((resolve) => setTimeout(resolve));
};

test("a slow load shows nothing", () => {
  expect(screen()).toBeNull();
});

test("an error before the app mounts shows the screen with the error and Reload", async () => {
  window.dispatchEvent(new ErrorEvent("error", { error: new Error("boom"), message: "boom" }));
  expect(screen()?.querySelector("h1")?.textContent).toBe("NextRole couldn't start");
  expect(screen()?.querySelector("p")?.textContent).toBe("boom");
  expect(screen()?.querySelector("button")?.textContent).toBe("Reload");
  await mount();
  expect(screen()).toBeNull();
});

test("an app script that fails to load shows the screen", () => {
  const script = document.createElement("script");
  document.body.append(script);
  script.dispatchEvent(new Event("error"));
  script.remove();
  expect(screen()?.querySelector("p")?.textContent).toBe("Couldn't load the app files.");
});

test("a rejection before mount shows its message", () => {
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: new Error("no chunk") }));
  expect(screen()?.querySelector("p")?.textContent).toBe("no chunk");
});

test("errors after the app mounts show nothing", async () => {
  await mount();
  window.dispatchEvent(new ErrorEvent("error", { error: new Error("late"), message: "late" }));
  expect(screen()).toBeNull();
});
