import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

// These deliberately invalid fixtures fail preflight before any network request.
const fixture = {
  SUPABASE_URL: "https://project.example.invalid",
  SUPABASE_SERVICE_ROLE_KEY: "test-placeholder-not-a-credential",
  PARTICIPANT_001_CODE: "fixture-participant-one",
  PARTICIPANT_002_CODE: "fixture-participant-two",
  ADMIN_EMAIL: "administrator@example.invalid",
  ADMIN_PASSWORD: "fixture-administrator-password",
};
function rejected(overrides, expected) {
  const result = spawnSync(process.execPath, ["scripts/provision.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...fixture, ...overrides },
    encoding: "utf8",
    timeout: 5000,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.status, 1);
  assert.match(result.stderr, expected);
  assert.equal(result.stdout, "");
  for (const key of [
    "SUPABASE_SERVICE_ROLE_KEY",
    "PARTICIPANT_001_CODE",
    "PARTICIPANT_002_CODE",
    "ADMIN_PASSWORD",
  ]) {
    assert.equal(
      result.stderr.includes(overrides[key] ?? fixture[key]),
      false,
      `${key} leaked`,
    );
  }
}
test("provisioning rejects normalized participant email as administrator", () => {
  rejected(
    { ADMIN_EMAIL: "  PARTICIPANT001@PROTOCOL.INVALID  " },
    /Admin email must be separate/,
  );
});
test("provisioning rejects an administrator password shared with a participant", () => {
  rejected({ ADMIN_PASSWORD: fixture.PARTICIPANT_001_CODE }, /must all differ/);
});
test("provisioning rejects whitespace-only personal codes", () => {
  rejected(
    { PARTICIPANT_002_CODE: " ".repeat(24) },
    /must contain at least 16 characters/,
  );
});
