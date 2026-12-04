import { computeLineDiff } from "@/core/diff";
import {
  extractSignatureHeader,
  signHmacSha256,
  signStripeSignature,
  verifyWebhookSignature,
} from "@/core/hmac";
import { generateAllSnippets } from "@/core/snippets";
import { validateEnv } from "@/lib/env";
import { describe, expect, it } from "vitest";

describe("TraceLab — HMAC Verification, LCS Diff & Code Snippets", () => {
  it("verifies GitHub, Stripe, raw-hex, invalid, and tampered HMAC-SHA256 signatures", () => {
    const payload = JSON.stringify({ event: "invoice.paid", id: "evt_1" });
    const secret = "tracelab-demo-webhook-secret";
    const githubSig = signHmacSha256(payload, secret);
    const rawHex = githubSig.slice("sha256=".length);
    const stripeSig = signStripeSignature(payload, secret, 1732560000);

    expect(verifyWebhookSignature(payload, githubSig, secret)).toMatchObject({
      valid: true,
      format: "github",
    });
    expect(verifyWebhookSignature(payload, stripeSig, secret)).toMatchObject({
      valid: true,
      format: "stripe",
    });
    expect(verifyWebhookSignature(payload, rawHex, secret)).toMatchObject({
      valid: true,
      format: "raw",
    });
    expect(
      verifyWebhookSignature(payload, githubSig, "wrong-secret").valid,
    ).toBe(false);
    expect(verifyWebhookSignature(`${payload} `, githubSig, secret).valid).toBe(
      false,
    );
    expect(verifyWebhookSignature(`${payload} `, stripeSig, secret).valid).toBe(
      false,
    );
    expect(verifyWebhookSignature(payload, undefined, secret).valid).toBe(
      false,
    );
  });

  it("extracts supported signature headers case-insensitively", () => {
    const detected = extractSignatureHeader({
      "Content-Type": "application/json",
      "X-Hub-Signature-256": "sha256=abcdef",
    });
    expect(detected).toEqual({
      headerName: "X-Hub-Signature-256",
      value: "sha256=abcdef",
    });
    expect(
      extractSignatureHeader({ "content-type": "application/json" }),
    ).toBeNull();
  });

  it("generates cURL, TypeScript fetch, and Python requests snippets cleanly", () => {
    const snippets = generateAllSnippets({
      method: "POST",
      url: "http://localhost:3008/api/hook/demo-bin",
      headers: {
        host: "localhost:3008",
        "content-length": "24",
        "content-type": "application/json",
        "x-custom": "it's-ok",
      },
      body: '{"ok":true}',
    });

    expect(snippets.curl).toContain(
      "curl -X POST 'http://localhost:3008/api/hook/demo-bin'",
    );
    expect(snippets.curl).toContain("'x-custom: it'\\''s-ok'");
    expect(snippets.curl).not.toContain("content-length");
    expect(snippets.typescript).toContain(
      'await fetch("http://localhost:3008/api/hook/demo-bin"',
    );
    expect(snippets.typescript).toContain('"method": "POST"');
    expect(snippets.python).toContain("import requests");
    expect(snippets.python).toContain(
      'requests.request("POST", url, headers=headers, data=data, timeout=8)',
    );

    const getSnippets = generateAllSnippets({
      method: "GET",
      url: "http://localhost:3008/api/hook/demo-bin",
      headers: {},
      body: "",
    });
    expect(getSnippets.curl).not.toContain(" -d ");
    expect(getSnippets.python).not.toContain("data=data");
  });

  it("computes accurate line-by-line LCS diff with added, removed, and unchanged lines", () => {
    const before = [
      "{",
      '  "status": "degraded",',
      '  "latency": 900',
      "}",
    ].join("\n");
    const after = [
      "{",
      '  "status": "ok",',
      '  "latency": 900,',
      '  "region": "us-east"',
      "}",
    ].join("\n");
    const diff = computeLineDiff(before, after);

    expect(diff.some((d) => d.type === "unchanged" && d.line === "{")).toBe(
      true,
    );
    expect(
      diff.some((d) => d.type === "removed" && d.line.includes('"degraded"')),
    ).toBe(true);
    expect(
      diff.some((d) => d.type === "added" && d.line.includes('"ok"')),
    ).toBe(true);
    expect(
      diff.some(
        (d) => d.type === "added" && d.line.includes('"region": "us-east"'),
      ),
    ).toBe(true);
  });

  it("validates environment variables and honors SKIP_ENV_VALIDATION=true", () => {
    const skipped = validateEnv({
      SKIP_ENV_VALIDATION: "true",
      NEXT_PUBLIC_APP_URL: "not-a-url",
    });
    expect(skipped.NEXT_PUBLIC_APP_URL).toBe("not-a-url");

    expect(() =>
      validateEnv({
        NEXT_PUBLIC_APP_URL: "not-a-url",
      }),
    ).toThrow();
  });
});
