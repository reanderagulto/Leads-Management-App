import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";

export const hashKey = (key: string) =>
  createHash("sha256").update(key).digest("hex");
export function generateKey() {
  const key = `clm_live_${randomBytes(24).toString("base64url")}`;
  return { key, key_prefix: key.slice(0, 14), key_hash: hashKey(key) };
}

const text = (max: number) => z.string().trim().max(max).optional();
export const leadSchema = z
  .object({
    form_name: z.string().trim().min(1).max(200),
    first_name: text(100),
    last_name: text(100),
    email: z.email().max(254).optional(),
    phone: text(40),
    message: text(10000),
    page_url: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .optional(),
    page_source: text(200),
    lead_source: text(200),
    inquiry_type: text(200),
    custom_fields: z.record(z.string(), z.unknown()).default({}),
    tracking: z.record(z.string(), z.string().max(500)).default({}),
  })
  .refine((l) => l.email || l.phone, {
    message: "Provide an email or phone number.",
  });

export const originAllowed = (origin: string | null, domain: string) => {
  if (!origin) return true; // server-to-server
  try {
    const host = new URL(origin).hostname;
    return host === domain || host === `www.${domain}`;
  } catch {
    return false;
  }
};
