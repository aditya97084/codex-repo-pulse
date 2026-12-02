import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  collectImpactEvidence,
  renderImpactMarkdown,
  summarizeExternalContributors,
} from '../src/index.js';

describe('impact evidence collector', () => {
  it('excludes owners, members, and collaborators from external contributor counts', () => {
    const items = [
      { user: { login: 'maintainer' }, author_association: 'OWNER' },
      { user: { login: 'team-member' }, author_association: 'MEMBER' },
      { user: { login: 'partner' }, author_association: 'COLLABORATOR' },
      { user: { login: 'first-timer' }, author_association: 'FIRST_TIME_CONTRIBUTOR' },
      { user: { login: 'returning' }, author_association: 'CONTRIBUTOR' },
      { user: { login: 'returning' }, author_association: 'CONTRIBUTOR' },
      { user: { login: 'unknown' }, author_association: 'NONE' },
    ];

    assert.deepEqual(summarizeExternalContributors(items, 'maintainer'), {
      externalMergedPullRequests: 4,
      uniqueExternalContributors: 3,
    });
  });

  it('collects repository impact evidence and renders honest markdown via injected fetch', async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes('/repos/demo/pkg')) {
        return new Response(
          JSON.stringify({
            full_name: 'demo/pkg',
            html_url: 'https://github.com/demo/pkg',
            description: 'Demo OSS package',
            owner: { login: 'demo', type: 'User' },
            created_at: '2024-01-01T00:00:00Z',
            pushed_at: '2026-12-01T00:00:00Z',
            default_branch: 'main',
            language: 'TypeScript',
            stargazers_count: 42,
            watchers_count: 42,
            forks_count: 5,
            open_issues_count: 2,
            license: { spdx_id: 'MIT' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      if (url.includes('repo%3Ademo%2Fpkg')) {
        return new Response(
          JSON.stringify({
            total_count: 2,
            items: [
              { user: { login: 'demo' }, author_association: 'OWNER' },
              { user: { login: 'alice' }, author_association: 'CONTRIBUTOR' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ total_count: 15, items: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    const report = await collectImpactEvidence('demo/pkg', {
      now: new Date('2026-12-02T00:00:00Z'),
      fetchImpl: mockFetch,
    });

    assert.equal(report.repository.name, 'demo/pkg');
    assert.equal(report.activity.uniqueExternalContributors, 1);
    assert.equal(report.activity.authoredMergedPullRequestsOutsideOwnerRepos, 15);

    const md = renderImpactMarkdown(report);
    assert.ok(md.includes('# Open-source impact evidence'));
    assert.ok(md.includes('demo/pkg'));
    assert.ok(md.includes('Manual verification needed'));
  });
});
