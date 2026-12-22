import { strict as assert } from 'node:assert';
import { setTimeout as wait } from 'node:timers/promises';
import { allowedHost } from './check-host.mjs';

export function requireDirectRelease(project) {
  assert(!project.rollingRelease, 'This workflow requires a single production switch.');
  assert(
    !['pending', 'in-progress'].includes(project.lastAliasRequest?.jobStatus),
    'Another domain operation is already in progress.',
  );
}

export function requireApproval(env) {
  assert.equal(env.GITHUB_ACTIONS, 'true', 'This task only runs in a protected manual workflow.');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  assert.equal(env.XSL_CONFIRM, 'xsl-design.com');
  assert(
    /^dpl_[a-zA-Z0-9]+$/.test(env.XSL_PREVIOUS || ''),
    'Provide the current known-good deployment ID.',
  );
  for (const key of ['VERCEL_ORG_ID', 'VERCEL_PROJECT_ID', 'VERCEL_TOKEN'])
    assert(env[key]?.trim(), 'Missing ' + key);
}
export async function rollout({
  stage,
  probe,
  promote,
  rollback,
  previous,
  checkPrevious,
  checkActive,
  pause = wait,
}) {
  // The last known-good deployment is recorded before any changes.
  await checkPrevious(previous);
  const staged = allowedHost(await stage());
  if (!staged.endsWith('.vercel.app')) throw Error('A unique staged deployment URL is required');
  await probe(staged);
  await checkPrevious(previous);
  try {
    await promote(staged);
  } catch (error) {
    // A lost CLI response does not tell us if the domain switch took effect.
    try {
      await checkActive(staged);
    } catch (status) {
      throw new AggregateError(
        [error, status],
        'Promotion status uncertain. Inspect the domain before retrying.',
      );
    }
  }
  let failure;
  for (let i = 0; i < 3; i++) {
    if (i) await pause(8000);
    try {
      await probe('https://xsl-design.com');
      await checkActive(staged);
      return staged;
    } catch (e) {
      failure = e;
    }
  }
  // Another person may have moved the domain during the health checks.
  try {
    await checkActive(staged);
  } catch (status) {
    throw new AggregateError(
      [failure, status],
      'Cannot confirm the failed release is still live. Automatic rollback stopped.',
    );
  }
  // Send a restore once. A CLI timeout can occur after the service accepted the change.
  const errors = [failure];
  try {
    await rollback(previous);
  } catch (error) {
    errors.push(error);
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt) await pause(5000);
    try {
      await checkPrevious(previous);
      break;
    } catch (error) {
      errors.push(error);
      if (attempt === 2)
        throw new AggregateError(
          errors,
          'Health check and automatic rollback failed verification. Inspect Vercel immediately.',
        );
    }
  }
  throw new Error('Health check failed. Restored the previous deployment.', { cause: failure });
}
