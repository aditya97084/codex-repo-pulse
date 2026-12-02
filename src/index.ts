import { existsSync, readdirSync, statSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

export interface AuditCheck {
  id: string;
  title: string;
  weight: number;
  passed: boolean;
  evidence: string;
  recommendation: string;
}

export interface AuditResult {
  targetDirectory: string;
  generatedAt: string;
  score: number;
  grade: "Strong" | "Developing" | "Needs attention";
  checks: AuditCheck[];
}

const SKIP_DIRECTORIES = new Set([
  ".git", "node_modules", "dist", "coverage", ".venv", "venv", "__pycache__",
]);

function isFile(root: string, relativePath: string): boolean {
  const fullPath = join(root, relativePath);
  try {
    return existsSync(fullPath) && statSync(fullPath).isFile();
  } catch {
    return false;
  }
}

function containsWorkflow(root: string): boolean {
  const workflowDir = join(root, ".github", "workflows");
  try {
    return readdirSync(workflowDir).some((name) => /\.(yaml|yml)$/i.test(name));
  } catch {
    return false;
  }
}

function containsIssueTemplate(root: string): boolean {
  const templateDir = join(root, ".github", "ISSUE_TEMPLATE");
  try {
    return readdirSync(templateDir).some((name) => /\.(md|yaml|yml)$/i.test(name));
  } catch {
    return false;
  }
}

function containsTestFile(root: string): boolean {
  const testPattern = /(^test_[^/]+\.py$)|(\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs))$/i;

  function walk(directory: string, depth: number): boolean {
    if (depth > 8) return false;

    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true });
    } catch {
      return false;
    }

    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!SKIP_DIRECTORIES.has(entry.name) && walk(join(directory, entry.name), depth + 1)) {
          return true;
        }
      } else if (entry.isFile() && testPattern.test(entry.name)) {
        return true;
      }
    }
    return false;
  }

  return walk(root, 0);
}

function hasWorkingPackageScripts(root: string): boolean {
  const packagePath = join(root, "package.json");
  if (!isFile(root, "package.json")) return false;

  try {
    const parsed = JSON.parse(readFileSync(packagePath, "utf8")) as {
      scripts?: Record<string, string>;
    };
    const scripts = parsed.scripts ?? {};
    const hasBuild = typeof scripts.build === "string" && scripts.build.trim().length > 0;
    const hasTest = typeof scripts.test === "string"
      && scripts.test.trim().length > 0
      && !/^echo\b.*\b(error|no test)\b.*&&\s*exit\s+0?\s*$/i.test(scripts.test.trim());
    return hasBuild && hasTest;
  } catch {
    return false;
  }
}

/**
 * Inspect repository practices without modifying the target directory.
 *
 * The score measures visible project hygiene only. It is not a security audit,
 * quality verdict, popularity metric, or third-party program eligibility test.
 */
export function auditRepository(targetDirectory: string = process.cwd()): AuditResult {
  const root = resolve(targetDirectory);

  const hasLicense = isFile(root, "LICENSE") || isFile(root, "LICENSE.md") || isFile(root, "LICENSE.txt");
  const hasCI = containsWorkflow(root);
  const hasTests = containsTestFile(root);
  const checks: AuditCheck[] = [
    {
      id: "readme",
      title: "Project documentation",
      weight: 12,
      passed: isFile(root, "README.md"),
      evidence: isFile(root, "README.md") ? "README.md is present." : "README.md is missing.",
      recommendation: "Explain the problem, intended users, installation, examples, and limitations.",
    },
    {
      id: "license",
      title: "Open-source license",
      weight: 12,
      passed: hasLicense,
      evidence: hasLicense ? "A license file is present." : "No license file was found.",
      recommendation: "Add a recognized license and make sure its terms match how the project is distributed.",
    },
    {
      id: "contributing",
      title: "Contribution guide",
      weight: 10,
      passed: isFile(root, "CONTRIBUTING.md"),
      evidence: "CONTRIBUTING.md is present.",
      recommendation: "Document setup, local checks, issue reporting, and the pull-request process.",
    },
    {
      id: "conduct",
      title: "Community standards",
      weight: 8,
      passed: isFile(root, "CODE_OF_CONDUCT.md"),
      evidence: "CODE_OF_CONDUCT.md is present.",
      recommendation: "Publish clear, enforceable expectations for respectful participation.",
    },
    {
      id: "security",
      title: "Security reporting policy",
      weight: 8,
      passed: isFile(root, "SECURITY.md"),
      evidence: "SECURITY.md is present.",
      recommendation: "Explain how to report vulnerabilities privately and what response to expect.",
    },
    {
      id: "ci",
      title: "Continuous integration",
      weight: 12,
      passed: hasCI,
      evidence: hasCI ? "A GitHub Actions workflow is present." : "No GitHub Actions workflow was found.",
      recommendation: "Run the real build and test suite on pushes and pull requests; do not mask failures.",
    },
    {
      id: "tests",
      title: "Automated tests",
      weight: 14,
      passed: hasTests,
      evidence: hasTests ? "At least one test file was found." : "No recognized automated test file was found.",
      recommendation: "Add repeatable tests for core behaviour, edge cases, and failure paths.",
    },
    {
      id: "scripts",
      title: "Build and test commands",
      weight: 8,
      passed: hasWorkingPackageScripts(root),
      evidence: hasWorkingPackageScripts(root)
        ? "package.json defines build and test scripts."
        : "A working build/test script pair was not found in package.json.",
      recommendation: "Make build and test commands deterministic and ensure test failures return a non-zero exit code.",
    },
    {
      id: "issue-templates",
      title: "Issue intake",
      weight: 6,
      passed: containsIssueTemplate(root),
      evidence: containsIssueTemplate(root) ? "Issue templates are present." : "No issue templates were found.",
      recommendation: "Provide focused bug-report and feature-request templates.",
    },
    {
      id: "pr-template",
      title: "Pull-request guidance",
      weight: 4,
      passed: isFile(root, ".github/PULL_REQUEST_TEMPLATE.md"),
      evidence: "A pull-request template is present.",
      recommendation: "Ask contributors for context, test evidence, and user-facing impact.",
    },
    {
      id: "changelog",
      title: "Change history",
      weight: 6,
      passed: isFile(root, "CHANGELOG.md"),
      evidence: "CHANGELOG.md is present.",
      recommendation: "Record user-visible changes and migration notes by release.",
    },
  ];

  const score = checks.reduce((total, check) => total + (check.passed ? check.weight : 0), 0);
  const grade: AuditResult["grade"] = score >= 85
    ? "Strong"
    : score >= 60
      ? "Developing"
      : "Needs attention";

  return {
    targetDirectory: root,
    generatedAt: new Date().toISOString(),
    score,
    grade,
    checks,
  };
}

export function renderAuditMarkdown(result: AuditResult): string {
  const rows = result.checks.map((check) => {
    const status = check.passed ? "Pass" : "Needs work";
    const nextStep = check.passed ? "—" : check.recommendation;
    return "| " + check.title + " | " + status + " | " + check.weight + " | " + nextStep + " |";
  });

  return [
    "# Repository hygiene report",
    "",
    "- **Score:** " + result.score + "/100 (" + result.grade + ")",
    "- **Generated:** " + result.generatedAt,
    "- **Directory:** \`" + result.targetDirectory + "\`",
    "",
    "> This score describes repository hygiene checks only. It does not measure code correctness, security, popularity, or eligibility for any sponsorship or recognition program.",
    "",
    "| Area | Result | Weight | Recommended action |",
    "|---|---:|---:|---|",
    ...rows,
    "",
  ].join("\n");
}
