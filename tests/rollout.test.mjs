import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requireApproval, requireDirectRelease, rollout } from '../scripts/rollout.mjs';

const options = {
  GITHUB_ACTIONS: 'true',
  GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch',
  XSL_CONFIRM: 'xsl-design.com',
  XSL_PREVIOUS: 'dpl_Demo',
  VERCEL_ORG_ID: 'test',
  VERCEL_PROJECT_ID: 'test',
  VERCEL_TOKEN: 'test',
};
test('本机、分支推送、无明确确认或缺少上一版本均不能发布', () => {
  requireApproval(options);
  for (const key of Object.keys(options)) assert.throws(() => requireApproval({ ...options, [key]: '' }));
  for (const patch of [
    { GITHUB_REF: 'refs/heads/test' },
    { GITHUB_EVENT_NAME: 'push' },
    { XSL_PREVIOUS: 'HEAD' },
  ])
    assert.throws(() => requireApproval({ ...options, ...patch }));
});
function mock(fail = '') {
  const events = [];
  return {
    events,
    previous: 'dpl_previous',
    pause: async () => {},
    stage: async () => {
      events.push('stage');
      return 'https://candidate.vercel.app';
    },
    probe: async (origin) => {
      const key = origin.includes('.vercel.app') ? 'candidate' : 'production';
      events.push(key);
      if (fail === key) throw Error('simulated ' + key);
    },
    checkPrevious: async (id) => {
      assert.equal(id, 'dpl_previous');
      events.push('current');
    },
    checkActive: async (url) => {
      assert.equal(url, 'https://candidate.vercel.app');
      events.push('active');
    },
    promote: async (url) => {
      assert.equal(url, 'https://candidate.vercel.app');
      events.push('promote');
    },
    rollback: async (id) => {
      assert.equal(id, 'dpl_previous');
      events.push('rollback');
    },
  };
}
test('候选页检查失败时保持原站', async () => {
  const ops = mock('candidate');
  await assert.rejects(rollout(ops), /simulated candidate/);
  assert.deepEqual(ops.events, ['current', 'stage', 'candidate']);
});
test('验证候选版并再次确认基线后才切换', async () => {
  const ops = mock();
  await rollout(ops);
  assert.deepEqual(ops.events, [
    'current',
    'stage',
    'candidate',
    'current',
    'promote',
    'production',
    'active',
  ]);
});
test('连续三次正式检查失败后回到记录的版本并确认', async () => {
  const ops = mock('production');
  await assert.rejects(rollout(ops), /Restored/);
  assert.deepEqual(ops.events, [
    'current',
    'stage',
    'candidate',
    'current',
    'promote',
    'production',
    'production',
    'production',
    'active',
    'rollback',
    'current',
  ]);
});
test('回滚失败会单独报告，禁止伪报恢复成功', async () => {
  const ops = mock('production');
  ops.rollback = async () => {
    ops.events.push('rollback');
    throw Error('interrupted');
  };
  const check = ops.checkPrevious;
  ops.checkPrevious = async (id) => {
    if (ops.events.includes('rollback')) throw Error('wrong deployment');
    return check(id);
  };
  await assert.rejects(rollout(ops), /automatic rollback failed/);
});
test('回滚响应丢失且域名状态延迟，仅读取并核实，不重复切换', async () => {
  const ops = mock('production');
  let changes = 0,
    reads = 0;
  ops.rollback = async () => {
    changes++;
    throw Error('timeout');
  };
  ops.checkPrevious = async () => {
    if (changes && ++reads === 1) throw Error('not yet updated');
  };
  await assert.rejects(rollout(ops), /Restored/);
  assert.equal(changes, 1);
  assert.equal(reads, 2);
});
test('分批切流或已有域名操作时拒绝整体上线', () => {
  requireDirectRelease({ lastAliasRequest: { jobStatus: 'succeeded' } });
  assert.throws(() => requireDirectRelease({ rollingRelease: { stages: [] } }));
  for (const jobStatus of ['pending', 'in-progress'])
    assert.throws(() => requireDirectRelease({ lastAliasRequest: { jobStatus } }));
});

test('验收过程中域名已被其他人切换时，不回滚别人的版本', async () => {
  const ops = mock('production');
  ops.checkActive = async () => {
    throw Error('different owner');
  };
  await assert.rejects(rollout(ops), /Automatic rollback stopped/);
  assert(!ops.events.includes('rollback'));
});
test('切换命令超时但域名已指向新版本，继续验收', async () => {
  const ops = mock();
  ops.promote = async () => {
    throw Error('timeout');
  };
  await rollout(ops);
  assert.deepEqual(ops.events.slice(-3), ['active', 'production', 'active']);
});
test('切换状态不明时，清楚报告并停止自动操作', async () => {
  const ops = mock();
  ops.promote = async () => {
    throw Error('timeout');
  };
  ops.checkActive = async () => {
    throw Error('inconclusive');
  };
  await assert.rejects(rollout(ops), /Promotion status uncertain/);
  assert(!ops.events.includes('rollback') && !ops.events.includes('production'));
});
