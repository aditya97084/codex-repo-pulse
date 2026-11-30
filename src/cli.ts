#!/usr/bin/env node

import { auditRepository } from './index.js';

console.log('⚡ Codex Repo Pulse v1.0.0 - Open Source Audit Engine');
console.log('----------------------------------------------------');

const results = auditRepository(process.cwd());

console.log(`📜 License File present:      ${results.hasLicense ? '✅ Yes' : '❌ No'}`);
console.log(`📖 README.md present:         ${results.hasReadme ? '✅ Yes' : '❌ No'}`);
console.log(`🤝 CONTRIBUTING.md present:   ${results.hasContributing ? '✅ Yes' : '❌ No'}`);
console.log(`⚙️ GitHub Actions CI present: ${results.hasCIWorkflow ? '✅ Yes' : '❌ No'}`);
console.log('----------------------------------------------------');
console.log(`🌟 Total Open-Source Health Score: ${results.healthScore}/100`);

if (results.healthScore >= 80) {
  console.log('\n✅ Result: EXCELLENT. Ready for OpenAI Codex OSS Sponsorship!');
} else {
  console.log('\n⚠️ Result: Improvement needed before sponsorship application.');
}
