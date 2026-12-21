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

  test('imageUrl sanitization blocks SVG XSS and javascript: URLs across posts and drafts', async () => {
    const xssUrls = [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+',
      'data:text/html,<script>alert(1)</script>',
      'http://evil.example/x.png',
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
      body: { username: 'admin', password: 'test-admin-secret-99' },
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

  test('post ownership enforcement and sanitized SQLite export strips other users secrets & hidden comments', async () => {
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

    // Export sanitized SQLite DB as Alice and verify Bob's rejected comment & Bob's username are NOT leaked in bytes!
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
