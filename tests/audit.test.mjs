import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditRepository, renderAuditMarkdown } from "../dist/index.js";

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "repo-pulse-"));
  return {
    root,
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
}

test("auditRepository reports a complete hygiene baseline", () => {
  const temp = fixture();
  try {
    for (const file of [
      "README.md",
      "LICENSE",
      "CONTRIBUTING.md",
      "CODE_OF_CONDUCT.md",
      "SECURITY.md",
      "CHANGELOG.md",
      ".github/PULL_REQUEST_TEMPLATE.md",
      ".github/ISSUE_TEMPLATE/bug_report.md",
      ".github/workflows/ci.yml",
      "tests/core.test.mjs",
    ]) {
      const destination = join(temp.root, file);
      mkdirSync(destination.slice(0, destination.lastIndexOf("/")), { recursive: true });
      writeFileSync(destination, "fixture\n");
    }
    writeFileSync(join(temp.root, "package.json"), JSON.stringify({
      scripts: { build: "tsc", test: "npm run build && node --test" },
    }));

    const result = auditRepository(temp.root);
    assert.equal(result.score, 100);
    assert.equal(result.grade, "Strong");
    assert.equal(result.checks.every((check) => check.passed), true);
  } finally {
    temp.cleanup();
  }
});

test("auditRepository gives no credit for an empty directory", () => {
  const temp = fixture();
  try {
    const result = auditRepository(temp.root);
    assert.equal(result.score, 0);
    assert.equal(result.grade, "Needs attention");
    assert.equal(result.checks.some((check) => !check.passed), true);
  } finally {
    temp.cleanup();
  }
});

test("audit report states what the score does not mean", () => {
  const temp = fixture();
  try {
    const markdown = renderAuditMarkdown(auditRepository(temp.root));
    assert.match(markdown, /does not measure code correctness, security, popularity/i);
    assert.match(markdown, /Recommended action/);
  } finally {
    temp.cleanup();
  }
});
