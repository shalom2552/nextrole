import { expect, test } from "vitest";
import { isPublicIp } from "./network.js";

test("private, reserved and mapped addresses are not public", () => {
  for (const blocked of [
    "127.0.0.1",
    "10.0.0.5",
    "100.100.1.1",
    "172.31.255.254",
    "192.168.1.10",
    "169.254.169.254",
    "0.0.0.0",
    "240.0.0.1",
    "::",
    "::1",
    "::7f00:1",
    "::ffff:7f00:1",
    "::ffff:127.0.0.1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "fd12::1",
    "fe80::1",
    "fec0::1",
    "ff02::1",
    "not an address",
  ]) {
    expect(isPublicIp(blocked), blocked).toBe(false);
  }
  for (const allowed of ["142.250.185.78", "1.1.1.1", "2607:f8b0:4005:80b::200e", "2a00:1450:4028:80b::200e"]) expect(isPublicIp(allowed), allowed).toBe(true);
});
