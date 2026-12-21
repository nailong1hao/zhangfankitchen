import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { startMockAiServer, startTestServer } from './helpers/testServer.mjs';

describe('Admin Console, Moderation Engine & Governance Tests', () => {
  let mockAi;
  let server;
  let adminToken;
  let userAToken;
  let userA;
  let userBToken;
  let userB;

  before(async () => {
    mockAi = await startMockAiServer(async ({ body }) => {
      const content = String(body?.messages?.[body.messages.length - 1]?.content ?? '');
      if (content.includes('MOCK_TIMEOUT')) {
        await new Promise((r) => setTimeout(r, 1500));
        return { status: 503, body: { error: 'upstream overloaded' } };
      }
      if (content.includes('MOCK_GARBAGE')) {
        return {
          body: { choices: [{ message: { content: '这不是JSON格式，随便说两句' } }] },
        };
      }
      if (content.includes('MOCK_HIGH_SCORE_CONTRADICT')) {
        // 模型口头说 approve 但给了 85 高危分，后端应保守转 reject
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'approve',
                    riskLevel: 'high',
                    score: 85,
                    categories: ['高风险矛盾'],
                    reason: '测试矛盾裁决兜底',
                  }),
                },
              },
            ],
          },
        };
      }
      if (content.includes('MOCK_REJECT')) {
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'reject',
                    riskLevel: 'high',
                    score: 88,
                    categories: ['违规内容'],
                    reason: 'Haiku 5.5 判定高风险违规',
                  }),
                },
              },
            ],
          },
        };
      }
      if (content.includes('MOCK_REVIEW')) {
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'review',
                    riskLevel: 'medium',
                    score: 48,
                    categories: ['疑似引流'],
                    reason: 'Haiku 5.5 建议人工复核',
                  }),
                },
              },
            ],
          },
        };
      }
      return {
        body: {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  decision: 'approve',
                  riskLevel: 'low',
                  score: 10,
                  categories: ['正常美食分享'],
                  reason: 'Haiku 5.5 审核通过',
                }),
              },
            },
          ],
        },
      };
    });

    server = await startTestServer({
      aiBaseUrl: mockAi.baseUrl,
      aiApiKey: 'mock-admin-test-key',
      adminUsername: 'admin',
      adminPassword: 'strong-admin-password-42',
    });

    const loginRes = await server.request('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'strong-admin-password-42' },
    });
    assert.equal(loginRes.status, 200);
    adminToken = loginRes.json.token;

    const regA = await server.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'mod_alice', password: 'password123', nickname: '审查测试A' },
    });
    assert.equal(regA.status, 201);
    userAToken = regA.json.token;
    userA = regA.json.user;

    const regB = await server.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'mod_bob', password: 'password123', nickname: '审查测试B' },
    });
    assert.equal(regB.status, 201);
    userBToken = regB.json.token;
    userB = regB.json.user;
  });

  after(async () => {
    await server?.stop();
    await mockAi?.close();
  });

  test('security headers isolate /admin from framing while allowing GitHub Pages on /', async () => {
    const rootRes = await server.request('/');
    assert.equal(rootRes.headers.get('x-frame-options'), null);
    assert.match(
      rootRes.headers.get('content-security-policy') || '',
      /frame-ancestors 'self' https:\/\/nailong1hao\.github\.io/
    );

    const adminRes = await server.request('/admin/');
    assert.equal(adminRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(adminRes.headers.get('content-security-policy'), "frame-ancestors 'self'");
  });

  test('admin JWT isolation rejects user tokens and wrong credentials', async () => {
    const wrongPass = await server.request('/api/admin/login', {
      method: 'POST',
      body: { username: 'admin', password: 'wrong' },
    });
    assert.equal(wrongPass.status, 401);

    const userHitsAdmin = await server.request('/api/admin/overview', { token: userAToken });
    assert.equal(userHitsAdmin.status, 401);

    // Admin token cannot masquerade as normal app user
    const adminHitsApp = await server.request('/api/bootstrap', { token: adminToken });
    assert.equal(adminHitsApp.status, 401);
  });

  test('AI moderation handles image-only posts, contradictory high scores, garbage JSON, and upstream 503 safely', async () => {
    // 1. Image-only post without text -> must go to pending (human review)
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const imgOnly = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: '', content: '', imageUrl: tinyPng, tags: ['#晒图'] },
    });
    assert.equal(imgOnly.status, 201);
    assert.equal(imgOnly.json.post.moderationStatus, 'pending');

    // 2. Contradictory approve + score 85 -> must conservatively reject
    const contradict = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: 'MOCK_HIGH_SCORE_CONTRADICT', content: '测试矛盾裁决' },
    });
    assert.equal(contradict.status, 201);
    assert.equal(contradict.json.post.moderationStatus, 'rejected');

    // 3. Garbage non-JSON from AI -> must conservatively fall back to pending (never auto-approve)
    const garbage = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: 'MOCK_GARBAGE', content: '模型乱输出测试' },
    });
    assert.equal(garbage.status, 201);
    assert.equal(garbage.json.post.moderationStatus, 'pending');
    assert.equal(garbage.json.post.moderationSource, 'fallback');

    // 4. Upstream 503 failure -> must conservatively fall back to pending
    const failedAi = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: 'MOCK_TIMEOUT', content: '上游503故障测试' },
    });
    assert.equal(failedAi.status, 201);
    assert.equal(failedAi.json.post.moderationStatus, 'pending');
    assert.equal(failedAi.json.post.moderationSource, 'fallback');

    // 5. Soft local rule overrides AI approve if suspicious WeChat promo slips past AI
    const softOverride = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: '家常菜分享', content: '加我微信 abc123456 一起买食材' },
    });
    assert.equal(softOverride.status, 201);
    assert.equal(softOverride.json.post.moderationStatus, 'pending');
  });

  test('challenge publish, push, AI-review approval participant sync, and delete cleanup', async () => {
    const chRes = await server.request('/api/admin/challenges', {
      method: 'POST',
      token: adminToken,
      body: {
        title: '秋季板栗鸡大赛',
        subtitle: '一口秋日暖香',
        description: '欢迎投稿',
        rules: '带图发布',
        isOfficial: true,
        status: 'active',
        pushNow: true,
        pushMessage: '限时开赛',
      },
    });
    assert.equal(chRes.status, 201);
    const chId = chRes.json.challenge.id;
    assert.ok(chRes.json.recipientCount >= 2);
    assert.equal(chRes.json.challenge.participants, 0);

    // User A submits a challenge post that initially lands in pending
    const pendingEntry = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: {
        title: 'MOCK_REVIEW 我的板栗鸡参赛作品',
        content: '很香很下饭',
        challengeId: chId,
      },
    });
    assert.equal(pendingEntry.status, 201);
    assert.equal(pendingEntry.json.post.moderationStatus, 'pending');
    const entryPostId = pendingEntry.json.post.id;

    // While pending, challenge participants MUST still be 0
    const chBefore = (await server.request('/api/admin/challenges', { token: adminToken })).json.challenges.find(
      (c) => c.id === chId
    );
    assert.equal(chBefore.participants, 0);

    // Now switch Mock AI to approve, and trigger Admin AI Recheck!
    const prevHandler = null;
    void prevHandler;
    mockAi.setHandler(async () => ({
      body: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: 'approve',
                riskLevel: 'low',
                score: 5,
                categories: ['正常参赛'],
                reason: 'AI 重审通过',
              }),
            },
          },
        ],
      },
    }));

    const recheckRes = await server.request(`/api/admin/posts/${entryPostId}/ai-review`, {
      method: 'POST',
      token: adminToken,
      body: {},
    });
    assert.equal(recheckRes.status, 200);
    assert.equal(recheckRes.json.post.moderationStatus, 'approved');

    // After AI Recheck approves a challenge post, challenge participants MUST sync to 1!
    const chAfter = (await server.request('/api/admin/challenges', { token: adminToken })).json.challenges.find(
      (c) => c.id === chId
    );
    assert.equal(
      chAfter.participants,
      1,
      'AI recheck approving a challenge post must sync challenge participants count'
    );

    // Deleting the challenge must also clear dangling challenge_id references on posts
    const delCh = await server.request(`/api/admin/challenges/${chId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delCh.status, 200);

    const postAfterDel = (
      await server.request('/api/admin/posts?status=all', { token: adminToken })
    ).json.posts.find((p) => p.id === entryPostId);
    assert.equal(
      postAfterDel.challengeId,
      undefined,
      'Deleting a challenge should clear dangling challenge_id on community_posts'
    );
  });

  test('post pin ordering, comment review/delete, and admin user governance including demo ban enforcement', async () => {
    const p1 = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: '普通旧帖', content: '第一篇正常帖子' },
    });
    const p2 = await server.request('/api/posts', {
      method: 'POST',
      token: userAToken,
      body: { title: '普通新帖', content: '第二篇正常帖子' },
    });
    const pinRes = await server.request(`/api/admin/posts/${p1.json.post.id}/pin`, {
      method: 'PATCH',
      token: adminToken,
      body: { pinned: true },
    });
    assert.equal(pinRes.status, 200);

    const bobFeed = (await server.request('/api/bootstrap', { token: userBToken })).json.posts;
    const idx1 = bobFeed.findIndex((p) => p.id === p1.json.post.id);
    const idx2 = bobFeed.findIndex((p) => p.id === p2.json.post.id);
    assert.ok(idx1 >= 0 && idx2 >= 0 && idx1 < idx2, 'Pinned older post must appear before newer unpinned post');

    // Comment moderation: force review -> hidden from user A -> admin approves -> visible -> admin deletes -> gone
    mockAi.setHandler(async () => ({
      body: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                decision: 'review',
                riskLevel: 'medium',
                score: 46,
                categories: ['待复核'],
                reason: '待人工核查评论',
              }),
            },
          },
        ],
      },
    }));

    const cmtRes = await server.request(`/api/posts/${p2.json.post.id}/comments`, {
      method: 'POST',
      token: userBToken,
      body: { content: '这是一条待复核的评论' },
    });
    assert.equal(cmtRes.status, 201);
    const cmtId = cmtRes.json.comment.id;
    assert.equal(cmtRes.json.comment.moderationStatus, 'pending');

    const aPostBefore = (await server.request('/api/bootstrap', { token: userAToken })).json.posts.find(
      (p) => p.id === p2.json.post.id
    );
    assert.equal(aPostBefore.comments.some((c) => c.id === cmtId), false);

    const approveCmt = await server.request(
      `/api/admin/posts/${p2.json.post.id}/comments/${cmtId}/review`,
      { method: 'POST', token: adminToken, body: { status: 'approved', reason: '内容正常放行' } }
    );
    assert.equal(approveCmt.status, 200);

    const aPostAfter = (await server.request('/api/bootstrap', { token: userAToken })).json.posts.find(
      (p) => p.id === p2.json.post.id
    );
    assert.equal(aPostAfter.comments.some((c) => c.id === cmtId), true);

    const delCmt = await server.request(`/api/admin/posts/${p2.json.post.id}/comments/${cmtId}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delCmt.status, 200);

    // Banning demo user MUST also block POST /api/auth/demo!
    const banDemo = await server.request('/api/admin/users/user-demo/ban', {
      method: 'PATCH',
      token: adminToken,
      body: { banned: true, reason: '演示暂停测试' },
    });
    assert.equal(banDemo.status, 200);

    const demoAttempt = await server.request('/api/auth/demo', { method: 'POST' });
    assert.equal(
      demoAttempt.status,
      403,
      `Banned demo user must be blocked on /api/auth/demo, got HTTP ${demoAttempt.status}`
    );

    // Unban demo user and verify reset password on userB
    await server.request('/api/admin/users/user-demo/ban', {
      method: 'PATCH',
      token: adminToken,
      body: { banned: false },
    });

    const resetRes = await server.request(`/api/admin/users/${userB.id}/reset-password`, {
      method: 'POST',
      token: adminToken,
      body: { password: 'newPassword888' },
    });
    assert.equal(resetRes.status, 200);

    const oldLogin = await server.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'mod_bob', password: 'password123' },
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await server.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'mod_bob', password: 'newPassword888' },
    });
    assert.equal(newLogin.status, 200);
  });
});
