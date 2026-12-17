import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export class AuditInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditInputError";
  }
}

const BLOCKED_MESSAGE =
  "That URL is not allowed. This audit only fetches public websites.";

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value >>> 0;
}

function inCidr(ip: number, base: string, bits: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ip & mask) === (baseInt & mask);
}

const IPV4_BLOCKS: readonly [string, number][] = [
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
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

export function isBlockedIPv4(ip: string): boolean {
  const value = ipv4ToInt(ip);
  if (value === null) return true;
  return IPV4_BLOCKS.some(([base, bits]) => inCidr(value, base, bits));
}

function expandIPv6(ip: string): number[] | null {
  let value = ip.toLowerCase();
  const dotted = value.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dotted) {
    const v4 = ipv4ToInt(dotted[2]);
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    value = `${dotted[1]}${hi}:${lo}`;
  }

  const halves = value.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 ? (halves[1] ? halves[1].split(":") : []) : [];
  if (halves.length === 1 && head.length !== 8) return null;
  const missing = 8 - head.length - tail.length;
  if (missing < 0) return null;
  const groups = halves.length === 1 ? head : [...head, ...Array(missing).fill("0"), ...tail];
  if (groups.length !== 8) return null;

  const numbers: number[] = [];
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    numbers.push(parseInt(group, 16));
  }
  return numbers;
}

function embeddedIPv4(groups: number[]): string {
  const high = groups[6] ?? 0;
  const low = groups[7] ?? 0;
  return `${(high >>> 8) & 255}.${high & 255}.${(low >>> 8) & 255}.${low & 255}`;
}

export function isBlockedIPv6(ip: string): boolean {
  const groups = expandIPv6(ip);
  if (!groups) return true;
  const first = groups[0] ?? 0;
  const second = groups[1] ?? 0;

  if (groups.every((part) => part === 0)) return true;
  if (groups.slice(0, 7).every((part) => part === 0) && groups[7] === 1) return true;

  const v4Mapped =
    groups.slice(0, 5).every((part) => part === 0) && (groups[5] === 0xffff || groups[5] === 0);
  if (v4Mapped && !(groups[5] === 0 && groups[6] === 0 && (groups[7] === 0 || groups[7] === 1))) {
    return isBlockedIPv4(embeddedIPv4(groups));
  }

  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xff00) === 0xff00) return true;
  if (first === 0x2001 && second === 0x0db8) return true;
  return false;
}

export function isBlockedIp(address: string): boolean {
  const kind = isIP(address);
  if (kind === 4) return isBlockedIPv4(address);
  if (kind === 6) return isBlockedIPv6(address);
  return true;
}

function bareHost(hostname: string): string {
  return hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
}

/** True for raw private IPs, localhost, and names that must never be resolved. */
export function isBlockedHostname(hostname: string): boolean {
  const host = bareHost(hostname);
  if (!host || host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (isIP(host)) return isBlockedIp(host);
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;
  if (/^(\d+\.)+\d+$/.test(host)) return true;
  return false;
}

export function normalizeAuditUrl(input: string): URL {
  const trimmed = input.trim();
  if (!trimmed) throw new AuditInputError("Enter a URL to audit.");
  if (trimmed.length > 2048) throw new AuditInputError("That URL is too long.");
  if (/\s/.test(trimmed)) throw new AuditInputError("That does not look like a URL.");

  let raw = trimmed;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    raw = `https://${raw}`;
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AuditInputError("That does not look like a URL.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AuditInputError("Only http and https URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new AuditInputError("URLs with a username or password are not allowed.");
  }
  return url;
}

export async function assertPublicUrl(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AuditInputError("Only http and https URLs are allowed.");
  }
  if (url.username || url.password) {
    throw new AuditInputError("URLs with a username or password are not allowed.");
  }
  if (isBlockedHostname(url.hostname)) {
    throw new AuditInputError(BLOCKED_MESSAGE);
  }

  let records: { address: string }[];
  try {
    records = await lookup(url.hostname, { all: true, verbatim: true });
  } catch {
    throw new AuditInputError("Could not resolve that hostname.");
  }
  if (records.length === 0) {
    throw new AuditInputError("Could not resolve that hostname.");
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new AuditInputError(BLOCKED_MESSAGE);
    }
  }
}
