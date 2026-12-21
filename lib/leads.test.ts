import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKey, hashKey, leadSchema, originAllowed } from "./leads.ts";

test("keys, validation, origin", () => {
  const k = generateKey();
  assert.match(k.key, /^clm_live_[\w-]{32}$/);
  assert.equal(hashKey(k.key), k.key_hash);
  const ok = leadSchema.parse({
    form_name: "Contact",
    email: "a@b.com",
    website_id: "spoof",
  });
  assert.equal("website_id" in ok, false);
  assert.equal(leadSchema.safeParse({ form_name: "Contact" }).success, false);
  assert.equal(originAllowed("https://www.example.com", "example.com"), true);
  assert.equal(
    originAllowed("https://example.com.evil.io", "example.com"),
    false,
  );
});
