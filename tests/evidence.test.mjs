import test from "node:test";
import assert from "node:assert/strict";
import { summarizeExternalContributors } from "../dist/evidence.js";

test("external contributor summary excludes owners, members, and collaborators", () => {
  const items = [
    { user: { login: "maintainer" }, author_association: "OWNER" },
    { user: { login: "team-member" }, author_association: "MEMBER" },
    { user: { login: "partner" }, author_association: "COLLABORATOR" },
    { user: { login: "first-timer" }, author_association: "FIRST_TIME_CONTRIBUTOR" },
    { user: { login: "returning" }, author_association: "CONTRIBUTOR" },
    { user: { login: "returning" }, author_association: "CONTRIBUTOR" },
    { user: { login: "unknown" }, author_association: "NONE" },
  ];

  assert.deepEqual(summarizeExternalContributors(items, "maintainer"), {
    externalMergedPullRequests: 4,
    uniqueExternalContributors: 3,
  });
});

test("external contributor summary handles empty search results", () => {
  assert.deepEqual(summarizeExternalContributors([], "maintainer"), {
    externalMergedPullRequests: 0,
    uniqueExternalContributors: 0,
  });
});
