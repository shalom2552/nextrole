import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { copy } from "@nextrole/shared";

const blockedIpv4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  blockedIpv4.addSubnet(network, prefix, "ipv4");
}

const blockedIpv6 = new BlockList();
for (const [network, prefix] of [
  ["::", 96],
  ["::ffff:0:0", 96],
  ["64:ff9b::", 96],
  ["64:ff9b:1::", 48],
  ["100::", 64],
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["fc00::", 7],
  ["fe80::", 10],
  ["fec0::", 10],
  ["ff00::", 8],
] as const) {
  blockedIpv6.addSubnet(network, prefix, "ipv6");
}

const bareHost = (hostname: string) => hostname.toLowerCase().replace(/^\[|\]$|\.$/g, "");

export function isPublicIp(address: string): boolean {
  const bare = bareHost(address);
  const version = isIP(bare);
  if (version === 4) return !blockedIpv4.check(bare, "ipv4");
  return version === 6 && !blockedIpv6.check(bare, "ipv6");
}

export function isPrivateHost(hostname: string): boolean {
  const bare = bareHost(hostname);
  if (isIP(bare) !== 0) return !isPublicIp(bare);
  return bare === "localhost" || [".localhost", ".local", ".internal"].some((ending) => bare.endsWith(ending));
}

export class PrivateAddressError extends Error {}

export type Resolve = (hostname: string, done: (error: Error | null, addresses: LookupAddress[]) => void) => void;

const resolveAll: Resolve = (hostname, done) => dnsLookup(hostname, { all: true }, done);

export function publicLookup(resolve: Resolve = resolveAll): LookupFunction {
  return (hostname, options, done) => {
    resolve(hostname, (error, addresses) => {
      const [first] = addresses ?? [];
      if (error || !first) return done(error ?? new Error("no address found"), "");
      if (!addresses.every(({ address }) => isPublicIp(address))) return done(new PrivateAddressError(copy.server.externalCalendar.urlPrivateError), "");
      if (options.all) return done(null, addresses);
      done(null, first.address, first.family);
    });
  };
}
