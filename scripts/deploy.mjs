// This entry is deliberately unavailable to the local editor and every local build script.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { file, readJson, writeJson } from './staging.mjs';
import { requireApproval, requireDirectRelease, rollout } from './rollout.mjs';
import { checkPackage } from './package.mjs';
import { checkAnonymous, checkCloud, hasAutomation, validateDeployment } from './check-cloud.mjs';
const env = process.env;
requireApproval(env);
const record = readJson(file('.releases/candidate/manifest.json'));
const receipt = readJson(file('.releases/candidate/quality.json'));
const cwd = file('.releases/ready');
checkPackage(file('.releases/ready/.vercel/output'), record, receipt);
writeJson(file('.releases/ready/.vercel/project.json'), {
  projectId: env.VERCEL_PROJECT_ID,
  orgId: env.VERCEL_ORG_ID,
});
const exec = promisify(execFile);
async function vc(args, scopedEnv = {}) {
  try {
    // The CLI reads VERCEL_TOKEN from the environment. Never put it in curl's arguments.
    const { stdout } = await exec('vercel', ['--scope', env.VERCEL_ORG_ID, ...args], {
      env: { ...env, ...scopedEnv },
      cwd,
      maxBuffer: 2 * 1024 * 1024,
      timeout: args[0] === 'curl' ? 105000 : 480000,
    });
    return stdout.trim();
  } catch (err) {
    throw Error(
      'Vercel ' +
        args[0] +
        ' failed (' +
        (err.code ?? 'unknown') +
        '). Check deployment status before retrying.',
    );
  }
}
async function lookup(endpoint) {
  const res = await fetch(
    'https://api.vercel.com/' + endpoint + '?teamId=' + encodeURIComponent(env.VERCEL_ORG_ID),
    {
      headers: { Authorization: 'Bearer ' + env.VERCEL_TOKEN },
      redirect: 'error',
      signal: AbortSignal.timeout(18000),
    },
  );
  assert(res.ok, 'Cannot verify production assignment. Stopping.');
  return res.json();
}
const checkPrevious = async (previous) => {
  const project = await lookup('v9/projects/' + env.VERCEL_PROJECT_ID);
  assert.equal(project.id, env.VERCEL_PROJECT_ID);
  assert.equal(project.accountId, env.VERCEL_ORG_ID);
  requireDirectRelease(project);
  const binding = await lookup('v4/aliases/xsl-design.com');
  assert.equal(
    binding.deploymentId,
    previous,
    'The live domain changed, check the version before retrying.',
  );
  const current = await lookup('v13/deployments/' + previous);
  assert.equal(current.projectId, env.VERCEL_PROJECT_ID);
  assert.equal(current.id, previous);
  assert.equal(current.target, 'production');
  assert.equal(current.readyState, 'READY');
};
console.log('Approved release', record.revision, 'previous deployment', env.XSL_PREVIOUS);
const staged = await rollout({
  previous: env.XSL_PREVIOUS,
  checkPrevious,
  checkActive: async (origin) => {
    const binding = await lookup('v4/aliases/xsl-design.com');
    assert(/^dpl_[a-zA-Z0-9]+$/.test(binding.deploymentId));
    const active = await lookup('v13/deployments/' + binding.deploymentId);
    assert.equal(active.projectId, env.VERCEL_PROJECT_ID);
    assert.equal(active.id, binding.deploymentId);
    assert.equal(active.url, new URL(origin).hostname, 'A different deployment owns the domain.');
  },
  stage: () => vc(['deploy', '--yes', '--prod', '--prebuilt', '--skip-domain']),
  probe: async (origin) => {
    // The live site must work for an anonymous visitor, regardless of project protection.
    const staticDir = file('.releases/ready/.vercel/output/static');
    if (origin === 'https://xsl-design.com') return checkAnonymous(origin, record, staticDir);
    const info = await lookup('v13/deployments/' + new URL(origin).hostname);
    validateDeployment(origin, info, env.VERCEL_PROJECT_ID);
    assert.equal(info.target, 'production', 'A staged production deployment is required before promotion.');
    const project = await lookup('v9/projects/' + env.VERCEL_PROJECT_ID);
    assert.equal(project.id, env.VERCEL_PROJECT_ID);
    if (!hasAutomation(project)) return checkAnonymous(origin, record, staticDir);
    return checkCloud({
      base: origin,
      record,
      cli: vc,
      project,
      info,
      staticDir,
    });
  },
  promote: (url) => vc(['promote', url, '--timeout=5m']),
  rollback: (id) => vc(['rollback', id, '--timeout=5m']),
});
console.log('Deployment verified', staged);
