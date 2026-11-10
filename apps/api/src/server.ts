import { buildApp } from "./app.js";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

const app = buildApp({ logger: true });
await app.listen({ host: requireEnv("HOST"), port: Number(requireEnv("PORT")) });
