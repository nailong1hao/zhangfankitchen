import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { startMockAiServer, startTestServer } from './helpers/testServer.mjs';

describe('Backend Core API, Security, Boundaries & Persistence', () => {
  let mockAi;
  let server;
  let aliceToken;
  let aliceUser;
  let bobToken;
  let bobUser;

  before(async () => {
    mockAi = await startMockAiServer(async ({ body }) => {
      const userPrompt = String(body?.messages?.[body.messages.length - 1]?.content ?? '');
      if (userPrompt.includes('REJECT_ME')) {
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'reject',
                    riskLevel: 'high',
                    score: 90,
                    categories: ['违规测试'],
                    reason: '触发测试违规规则',
                  }),
                },
              },
            ],
          },
        };
      }
      if (userPrompt.includes('PENDING_ME')) {
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'review',
                    riskLevel: 'medium',
                    score: 52,
                    categories: ['待复核'],
                    reason: '需要人工复核',
                  }),
                },
              },
            ],
          },
        };
      }
      if (String(body?.messages?.[0]?.content ?? '').includes('内容安全审核官') ||
          String(body?.messages?.[0]?.content ?? '').includes('评论内容自动审核官')) {
        return {
          body: {
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    decision: 'approve',
                    riskLevel: 'low',
                    score: 8,
                    categories: ['正常分享'],
                    reason: '友善健康的美食内容',
                  }),
                },
              },
            ],
          },
        };
      }
      return {
        body: {
          choices: [{ message: { content: '推荐做番茄炒蛋，10分钟就能吃上热乎饭菜！' } }],
        },
      };
    });

    server = await startTestServer({
      aiBaseUrl: mockAi.baseUrl,
      aiApiKey: 'mock-ai-key',
      adminUsername: 'ops_secret_admin',
    });

    const r1 = await server.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'alice_api', password: 'password123', nickname: '阿狸小厨' },
    });
    assert.equal(r1.status, 201);
    aliceToken = r1.json.token;
    aliceUser = r1.json.user;

    const r2 = await server.request('/api/auth/register', {
      method: 'POST',
      body: { username: 'bob_api', password: 'password123', nickname: '鲍勃厨友' },
    });
    assert.equal(r2.status, 201);
    bobToken = r2.json.token;
    bobUser = r2.json.user;
  });

  after(async () => {
    await server?.stop();
    await mockAi?.close();
  });

  test('auth validation rejects reserved names, whitespace, short/oversized UTF-8 passwords and duplicates', async () => {
    const cases = [
      { body: { username: 'a', password: 'password123' }, status: 400 },
      { body: { username: 'npc_fake', password: 'password123' }, status: 400 },
      { body: { username: 'bad user', password: 'password123' }, status: 400 },
      { body: { username: 'DeMo', password: 'password123' }, status: 409 },
      { body: { username: 'shortpwd', password: '123' }, status: 400 },
      // 25 Chinese chars = 75 UTF-8 bytes > 72 byte bcrypt cap
      { body: { username: 'longcn', password: '密'.repeat(25) }, status: 400 },
      { body: { username: 'alice_api', password: 'password123' }, status: 409 },
    ];
    for (const c of cases) {
      const r = await server.request('/api/auth/register', { method: 'POST', body: c.body });
      assert.equal(r.status, c.status, `register case ${JSON.stringify(c.body)} got ${r.status}`);
    }

    const badLogin = await server.request('/api/auth/login', {
      method: 'POST',
      body: { username: 'alice_api', password: 'wrong-password' },
    });
    assert.equal(badLogin.status, 401);

    const noToken = await server.request('/api/bootstrap');
    assert.equal(noToken.status, 401);

    const unknownApi = await server.request('/api/does-not-exist', { token: aliceToken });
    assert.equal(unknownApi.status, 404);
    assert.ok(unknownApi.json?.error);
  });

  test('fridge CRUD, null-clearing optional fields, bounds validation, and user isolation', async () => {
    const badDays = await server.request('/api/fridge', {
      method: 'POST',
      token: aliceToken,
      body: { name: '鸡蛋', remainingDays: 99999 },
    });
    assert.equal(badDays.status, 400);

    const created = await server.request('/api/fridge', {
      method: 'POST',
      token: aliceToken,
      body: {
        name: '西红柿',
        remainingDays: 4,
        quantity: '3个',
        productionDate: '2026-12-20',
        shelfLifeDays: 7,
      },
    });
    assert.equal(created.status, 201);
    const id = created.json.item.id;
    assert.equal(created.json.item.quantity, '3个');

    // Bob cannot patch or delete Alice's fridge item
    const bobPatch = await server.request(`/api/fridge/${id}`, {
      method: 'PATCH',
      token: bobToken,
      body: { name: '被篡改' },
    });
    assert.equal(bobPatch.status, 404);

    const bobDel = await server.request(`/api/fridge/${id}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(bobDel.status, 404);

    // Explicit null clears optional fields
    const patched = await server.request(`/api/fridge/${id}`, {
      method: 'PATCH',
      token: aliceToken,
      body: { quantity: null, productionDate: null, shelfLifeDays: null, remainingDays: 2 },
    });
    assert.equal(patched.status, 200);
    assert.equal(patched.json.item.quantity, undefined);
    assert.equal(patched.json.item.productionDate, undefined);
    assert.equal(patched.json.item.shelfLifeDays, undefined);
    assert.equal(patched.json.item.remainingDays, 2);

    const del = await server.request(`/api/fridge/${id}`, {
      method: 'DELETE',
      token: aliceToken,
    });
    assert.equal(del.status, 200);
  });

  test('imageUrl sanitization blocks SVG XSS, javascript:, and protocol-relative URLs across posts, drafts, and creatives', async () => {
    const xssUrls = [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      'data:text/html,<script>alert(1)</script>',
      'http://evil.example/x.png',
      '//evil.example/a.png',
      '/\\evil.example/a.png',
    ];
    for (const badUrl of xssUrls) {
      const rPost = await server.request('/api/posts', {
        method: 'POST',
        token: aliceToken,
        body: { title: 'xss test', content: 'hi', imageUrl: badUrl },
      });
      assert.equal(rPost.status, 400, `post should reject imageUrl=${badUrl}`);

      const rDraft = await server.request('/api/drafts', {
        method: 'POST',
        token: aliceToken,
        body: { title: 'xss draft', content: 'hi', imageUrl: badUrl },
      });
      assert.equal(rDraft.status, 400, `draft should reject imageUrl=${badUrl}`);

      const rCreative = await server.request('/api/creatives', {
        method: 'POST',
        token: aliceToken,
        body: { title: 'xss creative', summary: 'hi', coverUrl: badUrl },
      });
      assert.equal(rCreative.status, 400, `creative should reject coverUrl=${badUrl}`);
    }
  });

  test('favorites/toggle cannot like or favorite hidden pending/rejected posts or offline challenges', async () => {
    // Alice creates a pending post and a rejected post
    const pendingRes = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: 'PENDING_ME 待审作品', content: 'PENDING_ME 正文', tags: ['#测试'] },
    });
    assert.equal(pendingRes.status, 201);
    assert.equal(pendingRes.json.post.moderationStatus, 'pending');
    const pendingId = pendingRes.json.post.id;

    const rejectedRes = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: 'REJECT_ME 违规作品', content: 'REJECT_ME 正文', tags: ['#测试'] },
    });
    assert.equal(rejectedRes.status, 201);
    assert.equal(rejectedRes.json.post.moderationStatus, 'rejected');
    const rejectedId = rejectedRes.json.post.id;

    // Bob MUST NOT be able to like or favorite Alice's pending or rejected post
    const bobLikePending = await server.request('/api/favorites/toggle', {
      method: 'POST',
      token: bobToken,
      body: { kind: 'like', category: 'notes', targetId: pendingId },
    });
    assert.ok(
      bobLikePending.status === 403 || bobLikePending.status === 404,
      `Bob should not like hidden pending post, got HTTP ${bobLikePending.status}`
    );

    const bobFavRejected = await server.request('/api/favorites/toggle', {
      method: 'POST',
      token: bobToken,
      body: { kind: 'favorite', category: 'notes', targetId: rejectedId },
    });
    assert.ok(
      bobFavRejected.status === 403 || bobFavRejected.status === 404,
      `Bob should not favorite hidden rejected post, got HTTP ${bobFavRejected.status}`
    );

    // Offline challenge created by admin
    const adminLogin = await server.request('/api/admin/login', {
      method: 'POST',
      body: { username: 'ops_secret_admin', password: 'test-admin-secret-99' },
    });
    const adminToken = adminLogin.json.token;
    const offlineCh = await server.request('/api/admin/challenges', {
      method: 'POST',
      token: adminToken,
      body: {
        title: '下线测试大赛',
        subtitle: '暂未上线',
        description: '测试',
        rules: '测试',
        isOfficial: true,
        status: 'offline',
        pushNow: false,
      },
    });
    assert.equal(offlineCh.status, 201);
    const chId = offlineCh.json.challenge.id;

    const bobLikeOfflineCh = await server.request('/api/favorites/toggle', {
      method: 'POST',
      token: bobToken,
      body: { kind: 'like', category: 'challenges', targetId: chId },
    });
    assert.ok(
      bobLikeOfflineCh.status === 403 || bobLikeOfflineCh.status === 404,
      `Bob should not like offline challenge, got HTTP ${bobLikeOfflineCh.status}`
    );
  });

  test('cart & checkout validate malformed items, negative prices, and empty carts', async () => {
    const emptyCheckout = await server.request('/api/orders/checkout', {
      method: 'POST',
      token: aliceToken,
      body: {},
    });
    assert.equal(emptyCheckout.status, 400);

    const badPrice = await server.request('/api/orders/checkout', {
      method: 'POST',
      token: aliceToken,
      body: {
        cart: [
          {
            item: {
              id: 'm-evil',
              name: '负数商品',
              seller: '黑商',
              category: '特色食材',
              price: -100,
              sales: 1,
              description: 'bad',
              art: 'tomato-egg',
            },
            quantity: 2,
          },
        ],
      },
    });
    assert.equal(badPrice.status, 400);

    // Tampering price on an official item must use server-authoritative catalog price (mk-2 = 19.9)
    const validCheckout = await server.request('/api/orders/checkout', {
      method: 'POST',
      token: aliceToken,
      body: {
        cart: [
          {
            item: {
              id: 'mk-2',
              name: '篡改名称',
              seller: '篡改卖家',
              category: '手工酱料',
              price: 0.01,
              sales: 1,
              description: 'tampered',
              art: 'osmanthus-latte',
            },
            quantity: 2,
          },
        ],
      },
    });
    assert.equal(validCheckout.status, 201);
    assert.equal(validCheckout.json.order.total, 39.8);
    assert.equal(validCheckout.json.order.items[0].item.price, 19.9);
  });

  test('post ownership enforcement and sanitized SQLite export strips other users secrets, private posts, offline challenges, and admin metadata', async () => {
    const approvedPost = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: '番茄炒蛋分享', content: '很好吃的一道家常菜', tags: ['#新手首秀'] },
    });
    assert.equal(approvedPost.status, 201);
    assert.equal(approvedPost.json.post.moderationStatus, 'approved');
    const postId = approvedPost.json.post.id;

    // Bob cannot delete Alice's post
    const bobDel = await server.request(`/api/posts/${postId}`, {
      method: 'DELETE',
      token: bobToken,
    });
    assert.equal(bobDel.status, 403);

    // Bob posts a rejected comment with sensitive text on Alice's approved post
    const secretBadComment = 'REJECT_ME_SENSITIVE_LEAK_MARKER_987654';
    const badCmt = await server.request(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { content: secretBadComment },
    });
    assert.equal(badCmt.status, 201);
    assert.equal(badCmt.json.comment.moderationStatus, 'rejected');

    // Bob creates a private post that must be stripped from Alice's DB export
    const bobPrivateSecret = 'BOB_PRIVATE_EXPORT_SECRET_778899';
    const bobPrivatePost = await server.request('/api/posts', {
      method: 'POST',
      token: bobToken,
      body: {
        title: bobPrivateSecret,
        content: '仅鲍勃自己可见的私密食谱心得',
        isPrivate: true,
      },
    });
    assert.equal(bobPrivatePost.status, 201);
    assert.equal(bobPrivatePost.json.post.isPrivate, true);

    // Admin creates an offline challenge, broadcasts an announcement, and reviews a post
    const adminLogin = await server.request('/api/admin/login', {
      method: 'POST',
      body: { username: 'ops_secret_admin', password: 'test-admin-secret-99' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.json.token;

    const offlineChallengeSecret = 'OFFLINE_CHALLENGE_EXPORT_SECRET_556677';
    const offlineCh = await server.request('/api/admin/challenges', {
      method: 'POST',
      token: adminToken,
      body: {
        title: offlineChallengeSecret,
        subtitle: '内部草稿',
        description: '未公开赛事',
        rules: '内部规则',
        isOfficial: true,
        status: 'offline',
        pushNow: false,
      },
    });
    assert.equal(offlineCh.status, 201);

    const annRes = await server.request('/api/admin/announcements', {
      method: 'POST',
      token: adminToken,
      body: { title: '导出脱敏测试公告', content: '用于校验 site_announcements 脱敏' },
    });
    assert.equal(annRes.status, 201);

    const pendingPost = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: 'PENDING_ME 人工审批脱敏测试', content: 'PENDING_ME 正文' },
    });
    assert.equal(pendingPost.status, 201);
    const reviewRes = await server.request(`/api/admin/posts/${pendingPost.json.post.id}/review`, {
      method: 'POST',
      token: adminToken,
      body: { status: 'approved', reason: '人工审核通过' },
    });
    assert.equal(reviewRes.status, 200);

    // Export sanitized SQLite DB as Alice and verify secrets/metadata are NOT leaked
    const exportRes = await fetch(`${server.baseUrl}/api/system/db-export`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    assert.equal(exportRes.status, 200);
    const buf = Buffer.from(await exportRes.arrayBuffer());
    assert.equal(buf.subarray(0, 15).toString('utf8'), 'SQLite format 3');
    assert.equal(
      buf.includes(Buffer.from('bob_api', 'utf8')),
      false,
      'Sanitized export must not leak other usernames'
    );
    assert.equal(
      buf.includes(Buffer.from(secretBadComment, 'utf8')),
      false,
      'Sanitized export must not leak other users rejected/pending comments inside comments_json'
    );
    assert.equal(
      buf.includes(Buffer.from(bobPrivateSecret, 'utf8')),
      false,
      'Sanitized export must strip other users is_private = 1 posts'
    );
    assert.equal(
      buf.includes(Buffer.from(offlineChallengeSecret, 'utf8')),
      false,
      'Sanitized export must strip offline challenges'
    );
    assert.equal(
      buf.includes(Buffer.from('ops_secret_admin', 'utf8')),
      false,
      'Sanitized export must redact admin username from site_announcements and reviewed_by'
    );
    assert.equal(
      buf.includes(Buffer.from('admin:ops_secret_admin', 'utf8')),
      false,
      'Sanitized export must mask admin:* in reviewed_by'
    );
  });

  test('PATCH /api/posts/:id/visibility enforces strict boolean validation and hides private posts across bootstrap/sync/like/comment', async () => {
    const created = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: '可见性切换回归测试', content: '先公开再转为仅自己可见' },
    });
    assert.equal(created.status, 201);
    const postId = created.json.post.id;
    assert.equal(created.json.post.isPrivate, false);

    // Strict boolean validation
    for (const badBody of [{}, { isPrivate: 'false' }, { isPrivate: 'true' }, { isPrivate: 1 }, { isPrivate: null }]) {
      const badRes = await server.request(`/api/posts/${postId}/visibility`, {
        method: 'PATCH',
        token: aliceToken,
        body: badBody,
      });
      assert.equal(badRes.status, 400, `visibility patch ${JSON.stringify(badBody)} must return 400`);
    }

    // Bob cannot toggle Alice's post visibility
    const bobFlip = await server.request(`/api/posts/${postId}/visibility`, {
      method: 'PATCH',
      token: bobToken,
      body: { isPrivate: true },
    });
    assert.equal(bobFlip.status, 403);

    // Alice switches post to private
    const toPrivate = await server.request(`/api/posts/${postId}/visibility`, {
      method: 'PATCH',
      token: aliceToken,
      body: { isPrivate: true },
    });
    assert.equal(toPrivate.status, 200);
    assert.equal(toPrivate.json.post.isPrivate, true);

    // Alice still sees it in /api/sync; Bob must not see it in /api/bootstrap or /api/sync
    const aliceSync = await server.request('/api/sync', { token: aliceToken });
    assert.equal(aliceSync.status, 200);
    assert.equal(aliceSync.json.posts.some((p) => p.id === postId), true);

    const bobBoot = await server.request('/api/bootstrap', { token: bobToken });
    assert.equal(bobBoot.status, 200);
    assert.equal(bobBoot.json.posts.some((p) => p.id === postId), false);

    const bobSync = await server.request('/api/sync', { token: bobToken });
    assert.equal(bobSync.status, 200);
    assert.equal(bobSync.json.posts.some((p) => p.id === postId), false);

    // Bob cannot like, favorite, or comment on Alice's private post
    const bobLike = await server.request('/api/favorites/toggle', {
      method: 'POST',
      token: bobToken,
      body: { kind: 'like', category: 'notes', targetId: postId },
    });
    assert.ok(bobLike.status === 403 || bobLike.status === 404);

    const bobComment = await server.request(`/api/posts/${postId}/comments`, {
      method: 'POST',
      token: bobToken,
      body: { content: '尝试评论私密帖子' },
    });
    assert.equal(bobComment.status, 403);

    // Switching back to public restores Bob's visibility
    const toPublic = await server.request(`/api/posts/${postId}/visibility`, {
      method: 'PATCH',
      token: aliceToken,
      body: { isPrivate: false },
    });
    assert.equal(toPublic.status, 200);
    assert.equal(toPublic.json.post.isPrivate, false);

    const bobSyncAfter = await server.request('/api/sync', { token: bobToken });
    assert.equal(bobSyncAfter.status, 200);
    assert.equal(bobSyncAfter.json.posts.some((p) => p.id === postId), true);
  });

  test('creatives initial creator like, like toggle, unlock preserving coverUrl, and db-reset rolling back creatives.likes', async () => {
    const coverPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const createRes = await server.request('/api/creatives', {
      method: 'POST',
      token: aliceToken,
      body: {
        title: '桂花酒酿奶冻',
        summary: '香甜滑嫩的秋季甜品配方',
        category: 'drink',
        isPaid: true,
        price: 9.9,
        ingredients: ['纯牛奶 200ml', '酒酿 50g'],
        steps: ['混合加热', '冷藏定型'],
        coverUrl: coverPng,
      },
    });
    assert.equal(createRes.status, 201);
    const creativeId = createRes.json.creative.id;
    assert.equal(createRes.json.creative.likes, 1);
    assert.equal(createRes.json.creative.coverUrl, coverPng);

    // Creator's initial like is recorded in favorites_likes -> toggling unlikes to 0 (no double-like to 2)
    const aliceSync = await server.request('/api/sync', { token: aliceToken });
    assert.equal(aliceSync.status, 200);
    assert.equal(aliceSync.json.likedCreativeIds.includes(creativeId), true);

    const aliceUnlike = await server.request(`/api/creatives/${creativeId}/like`, {
      method: 'POST',
      token: aliceToken,
    });
    assert.equal(aliceUnlike.status, 200);
    assert.equal(aliceUnlike.json.liked, false);
    assert.equal(aliceUnlike.json.likes, 0);
    assert.equal(aliceUnlike.json.likedCreativeIds.includes(creativeId), false);

    const aliceRelike = await server.request(`/api/creatives/${creativeId}/like`, {
      method: 'POST',
      token: aliceToken,
    });
    assert.equal(aliceRelike.status, 200);
    assert.equal(aliceRelike.json.liked, true);
    assert.equal(aliceRelike.json.likes, 1);

    // Bob unlocks the paid creative -> coverUrl MUST be preserved in unlock response
    const unlockRes = await server.request(`/api/creatives/${creativeId}/unlock`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(unlockRes.status, 200);
    assert.equal(unlockRes.json.creative.unlocked, true);
    assert.equal(unlockRes.json.creative.coverUrl, coverPng);

    // Bob likes the creative (likes -> 2), then resets personal DB -> likes must roll back to 1
    const bobLike = await server.request(`/api/creatives/${creativeId}/like`, {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(bobLike.status, 200);
    assert.equal(bobLike.json.liked, true);
    assert.equal(bobLike.json.likes, 2);

    const bobReset = await server.request('/api/system/db-reset', {
      method: 'POST',
      token: bobToken,
    });
    assert.equal(bobReset.status, 200);
    assert.equal(bobReset.json.state.likedCreativeIds.includes(creativeId), false);
    const creativeAfterReset = bobReset.json.state.creatives.find((c) => c.id === creativeId);
    assert.equal(
      creativeAfterReset?.likes,
      1,
      'POST /api/system/db-reset must roll back creatives.likes for the resetting user'
    );
  });

  test('PATCH /api/profile validates privacyPrefs, merges partial updates without clobbering false booleans, and honors publicNewPosts=false', async () => {
    for (const invalidPrefs of [[], 'bad', null, 123, true]) {
      const badRes = await server.request('/api/profile', {
        method: 'PATCH',
        token: aliceToken,
        body: { privacyPrefs: invalidPrefs },
      });
      assert.equal(
        badRes.status,
        400,
        `PATCH /api/profile should reject privacyPrefs=${JSON.stringify(invalidPrefs)}`
      );
    }

    const setFalse = await server.request('/api/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: {
        privacyPrefs: {
          publicNewPosts: false,
          allowDmFromAll: false,
          dmAlerts: false,
          expiryAlerts: false,
        },
      },
    });
    assert.equal(setFalse.status, 200);
    assert.deepEqual(setFalse.json.profile.privacyPrefs, {
      dmAlerts: false,
      expiryAlerts: false,
      publicNewPosts: false,
      allowDmFromAll: false,
    });

    // Partial update touching only dmAlerts must preserve publicNewPosts=false, allowDmFromAll=false, expiryAlerts=false
    const partialPatch = await server.request('/api/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: { privacyPrefs: { dmAlerts: true } },
    });
    assert.equal(partialPatch.status, 200);
    assert.deepEqual(partialPatch.json.profile.privacyPrefs, {
      dmAlerts: true,
      expiryAlerts: false,
      publicNewPosts: false,
      allowDmFromAll: false,
    });

    // Omitting isPrivate on POST /api/posts must default to private when publicNewPosts=false
    const defaultPrivatePost = await server.request('/api/posts', {
      method: 'POST',
      token: aliceToken,
      body: { title: '默认私密新作品', content: '当 publicNewPosts=false 时自动仅自己可见' },
    });
    assert.equal(defaultPrivatePost.status, 201);
    assert.equal(defaultPrivatePost.json.post.isPrivate, true);

    const bobSync = await server.request('/api/sync', { token: bobToken });
    assert.equal(bobSync.status, 200);
    assert.equal(bobSync.json.posts.some((p) => p.id === defaultPrivatePost.json.post.id), false);

    // Restore default publicNewPosts=true for subsequent tests
    const restoreRes = await server.request('/api/profile', {
      method: 'PATCH',
      token: aliceToken,
      body: { privacyPrefs: { publicNewPosts: true } },
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.json.profile.privacyPrefs.publicNewPosts, true);
  });

  test('direct messages, AI assistant chat, check-ins, and concurrent writes stay consistent', async () => {
    const dmRes = await server.request('/api/messages', {
      method: 'POST',
      token: aliceToken,
      body: { peerName: '林小厨', content: '你好呀，番茄炒蛋放糖吗？', autoReply: true },
    });
    assert.equal(dmRes.status, 201);
    assert.ok(dmRes.json.reply);

    const chatRes = await server.request('/api/assistant/chat', {
      method: 'POST',
      token: aliceToken,
      body: { message: '我冰箱里只有番茄和鸡蛋，做什么好？' },
    });
    assert.equal(chatRes.status, 200);
    assert.ok(chatRes.json.assistantMessage?.content);

    // Media proxy & TTS input validation
    const badBvid = await server.request('/api/videos/bili/INVALID_ID');
    assert.equal(badBvid.status, 400);
    const unwhitelistedBvid = await server.request('/api/videos/bili/BV1xx411c7mD');
    assert.ok(unwhitelistedBvid.status === 403 || unwhitelistedBvid.status === 404);
    const emptyTts = await server.request('/api/tts?text=');
    assert.equal(emptyTts.status, 400);

    // Concurrent check-in writes
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        server.request('/api/check-ins', {
          method: 'POST',
          token: aliceToken,
          body: {
            recipeId: 'r-tomato-egg',
            recipeName: '番茄炒蛋',
            art: 'tomato-egg',
            note: `并发打卡 #${idx + 1}`,
            moodEmoji: '😄',
          },
        })
      )
    );
    for (const r of results) {
      assert.equal(r.status, 201);
    }

    const boot = await server.request('/api/bootstrap', { token: aliceToken });
    assert.equal(boot.status, 200);
    const notes = new Set(boot.json.checkIns.map((c) => c.note));
    for (let i = 1; i <= 5; i += 1) {
      assert.ok(notes.has(`并发打卡 #${i}`), `Missing concurrent check-in #${i}`);
    }
  });

  test('data persists cleanly across graceful server restart', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zhangfan-persist-'));
    const dbPath = path.join(tmpDir, 'persist.sqlite');
    const s1 = await startTestServer({ tmpDir, dbPath, keepTmpDirOnStop: true });
    try {
      const reg = await s1.request('/api/auth/register', {
        method: 'POST',
        body: { username: 'persist_user', password: 'password123', nickname: '持久厨友' },
      });
      assert.equal(reg.status, 201);
      const mtimeBefore = fs.statSync(dbPath).mtimeMs;
      const addFridge = await s1.request('/api/fridge', {
        method: 'POST',
        token: reg.json.token,
        body: { name: '持久胡萝卜', remainingDays: 6 },
      });
      assert.equal(addFridge.status, 201);
      // 等待防抖落盘完成（以磁盘文件 mtime 更新为准，避免 Windows 强杀进程或 NTFS fsync 抖动）
      const deadline = Date.now() + 3000;
      while (Date.now() < deadline) {
        if (fs.statSync(dbPath).mtimeMs > mtimeBefore) break;
        await new Promise((r) => setTimeout(r, 80));
      }
      await s1.stop();

      const s2 = await startTestServer({ tmpDir, dbPath, keepTmpDirOnStop: false });
      try {
        const login = await s2.request('/api/auth/login', {
          method: 'POST',
          body: { username: 'persist_user', password: 'password123' },
        });
        assert.equal(login.status, 200);
        assert.ok(
          login.json.state.fridgeItems.some((i) => i.name === '持久胡萝卜'),
          'Fridge item should survive graceful restart'
        );
      } finally {
        await s2.stop();
      }
    } catch (err) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      throw err;
    }
  });
});
