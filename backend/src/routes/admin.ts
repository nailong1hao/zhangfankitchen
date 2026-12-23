import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { config } from '../config.js';
import {
  getDatabaseEngineLabel,
  getDatabaseFileSize,
  getDb,
  getLastSyncedAt,
  runTx,
} from '../db/database.js';
import {
  broadcastNotificationToAllUsers,
  mapCommunityPostRow,
  pushNotificationToUser,
  safeJsonParse,
  writeAdminAuditLog,
} from '../db/repository.js';
import {
  isAdminAuthConfigured,
  requireAdmin,
  signAdminToken,
  verifyAdminCredentials,
  type AdminAuthenticatedRequest,
} from '../middleware/adminAuth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { moderatePostContent } from '../services/contentModeration.js';
import { formatChinaDateTime } from '../utils/timeFormat.js';
import type {
  AdminAuditLog,
  Challenge,
  ChallengeStatus,
  FoodArtKind,
  ModerationStatus,
  PostComment,
  SiteAnnouncement,
} from '../types.js';

export const adminRouter = Router();

const adminLoginRateLimit = createRateLimiter({
  bucket: 'admin-login',
  windowMs: 5 * 60 * 1000,
  maxRequests: 15,
  message: '管理员登录尝试过于频繁，请 5 分钟后再试',
});

const adminAiReviewRateLimit = createRateLimiter({
  bucket: 'admin-ai-review',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: 'AI 重审调用过于频繁，请稍后再试',
  keyGenerator: (req) => (req as AdminAuthenticatedRequest).admin?.username || req.ip || 'unknown',
});

function makeAdminId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

function getAdminUsername(req: AdminAuthenticatedRequest): string {
  if (!req.admin) {
    throw new Error('Missing authenticated admin');
  }
  return req.admin.username;
}

function syncChallengeJoinIfApproved(
  db: ReturnType<typeof getDb>,
  authorId: string,
  challengeId: string
): void {
  if (!challengeId) return;
  const challengeExists = db
    .prepare('SELECT id FROM challenges WHERE id = ? LIMIT 1;')
    .get(challengeId);
  if (!challengeExists) return;
  const joined = db
    .prepare('SELECT 1 FROM challenge_joins WHERE user_id = ? AND challenge_id = ? LIMIT 1;')
    .get(authorId, challengeId);
  if (!joined) {
    db.prepare(
      'INSERT INTO challenge_joins (user_id, challenge_id, joined_at) VALUES (?, ?, ?);'
    ).run(authorId, challengeId, new Date().toISOString());
    db.prepare('UPDATE challenges SET participants = participants + 1 WHERE id = ?;').run(
      challengeId
    );
  }
}

function mapChallengeRow(row: Record<string, unknown>): Challenge & { postCount?: number } {
  const rawStatus = String(row.status ?? 'active');
  return {
    id: String(row.id),
    title: String(row.title),
    subtitle: String(row.subtitle),
    description: String(row.description),
    rules: String(row.rules),
    isOfficial: Number(row.is_official ?? 0) === 1,
    author: String(row.author),
    participants: Number(row.participants ?? 0),
    likes: Number(row.likes ?? 0),
    prizes: safeJsonParse<string[]>(row.prizes_json, []),
    joined: false,
    art: String(row.art) as FoodArtKind,
    tag: String(row.tag),
    endDate: String(row.end_date),
    status: (rawStatus === 'offline' ? 'offline' : 'active') as ChallengeStatus,
    pushedAt: row.pushed_at ? String(row.pushed_at) : undefined,
    pushCount: Number(row.push_count ?? 0),
  };
}

// ============================================================
// Auth
// ============================================================
adminRouter.post('/login', adminLoginRateLimit, (req, res) => {
  if (!isAdminAuthConfigured()) {
    res.status(503).json({
      error: '服务端尚未配置管理员密码（ADMIN_PASSWORD），请先在 backend/.env 中配置后重启服务',
    });
    return;
  }

  const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!username || !password) {
    res.status(400).json({ error: '请输入管理员账号与密码' });
    return;
  }

  if (!verifyAdminCredentials(username, password)) {
    res.status(401).json({ error: '管理员账号或密码错误' });
    return;
  }

  const token = signAdminToken(config.adminUsername);
  runTx((db) => {
    writeAdminAuditLog(db, {
      adminUsername: config.adminUsername,
      action: 'admin_login',
      targetType: 'system',
      targetTitle: '管理员后台登录',
      detail: `来自 ${req.ip || 'unknown'} 的管理会话登录成功`,
    });
  });

  res.json({
    token,
    admin: { username: config.adminUsername },
  });
});

adminRouter.use(requireAdmin);

adminRouter.get('/me', (req: AdminAuthenticatedRequest, res) => {
  res.json({
    admin: req.admin,
    aiConfigured: Boolean(config.aiBaseUrl && config.aiApiKey),
    aiModerationModel: config.aiModerationModel,
  });
});

// ============================================================
// Overview Dashboard
// ============================================================
adminRouter.get('/overview', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const count = (sql: string): number => {
    const row = db.prepare(sql).get() as { c: number } | undefined;
    return Number(row?.c ?? 0);
  };

  const totalUsers = count("SELECT COUNT(*) AS c FROM users WHERE password_hash != '!locked-npc';");
  const bannedUsers = count(
    "SELECT COUNT(*) AS c FROM users WHERE password_hash != '!locked-npc' AND COALESCE(is_banned, 0) = 1;"
  );
  const totalPosts = count('SELECT COUNT(*) AS c FROM community_posts;');
  const approvedPosts = count(
    "SELECT COUNT(*) AS c FROM community_posts WHERE COALESCE(moderation_status, 'approved') = 'approved';"
  );
  const pendingPosts = count(
    "SELECT COUNT(*) AS c FROM community_posts WHERE moderation_status = 'pending';"
  );
  const rejectedPosts = count(
    "SELECT COUNT(*) AS c FROM community_posts WHERE moderation_status = 'rejected';"
  );
  const aiModeratedPosts = count(
    "SELECT COUNT(*) AS c FROM community_posts WHERE moderation_source = 'ai';"
  );

  // 统计所有帖子中的待审/驳回评论数
  const commentRows = db
    .prepare('SELECT comments_json FROM community_posts;')
    .all() as Array<{ comments_json: string }>;
  let totalComments = 0;
  let pendingComments = 0;
  let rejectedComments = 0;
  for (const r of commentRows) {
    const list = safeJsonParse<PostComment[]>(r.comments_json, []);
    totalComments += list.length;
    for (const c of list) {
      if (c.moderationStatus === 'pending') pendingComments += 1;
      else if (c.moderationStatus === 'rejected') rejectedComments += 1;
    }
  }

  const totalChallenges = count('SELECT COUNT(*) AS c FROM challenges;');
  const activeChallenges = count(
    "SELECT COUNT(*) AS c FROM challenges WHERE COALESCE(status, 'active') != 'offline';"
  );
  const officialChallenges = count('SELECT COUNT(*) AS c FROM challenges WHERE is_official = 1;');
  const participantsRow = db
    .prepare('SELECT COALESCE(SUM(participants), 0) AS s FROM challenges;')
    .get() as { s: number } | undefined;
  const totalChallengeParticipants = Number(participantsRow?.s ?? 0);

  const totalCreatives = count('SELECT COUNT(*) AS c FROM creatives;');
  const totalSeasonalDishes = count('SELECT COUNT(*) AS c FROM seasonal_dishes;');
  const totalRecipes = count('SELECT COUNT(*) AS c FROM recipes;');
  const totalAnnouncements = count('SELECT COUNT(*) AS c FROM site_announcements;');

  const recentAuditLogs: AdminAuditLog[] = (
    db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY rowid DESC LIMIT 12;')
      .all() as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    adminUsername: String(row.admin_username),
    action: String(row.action),
    targetType: String(row.target_type),
    targetId: row.target_id ? String(row.target_id) : undefined,
    targetTitle: row.target_title ? String(row.target_title) : undefined,
    detail: String(row.detail ?? ''),
    createdAt: String(row.created_at),
  }));

  res.json({
    stats: {
      totalUsers,
      bannedUsers,
      totalPosts,
      approvedPosts,
      pendingPosts,
      rejectedPosts,
      aiModeratedPosts,
      totalComments,
      pendingComments,
      rejectedComments,
      totalChallenges,
      activeChallenges,
      officialChallenges,
      totalChallengeParticipants,
      totalCreatives,
      totalSeasonalDishes,
      totalRecipes,
      totalAnnouncements,
    },
    system: {
      engine: getDatabaseEngineLabel(),
      dbSizeBytes: getDatabaseFileSize(),
      lastSyncedAt: getLastSyncedAt(),
      aiConfigured: Boolean(config.aiBaseUrl && config.aiApiKey),
      aiModerationModel: config.aiModerationModel,
      nodeVersion: process.version,
      uptimeSec: Math.round(process.uptime()),
    },
    recentAuditLogs,
  });
});

// ============================================================
// Community Posts & Comments Moderation
// ============================================================
adminRouter.get('/posts', (req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
  const sourceFilter = typeof req.query.source === 'string' ? req.query.source.trim() : 'all';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT * FROM community_posts
        ORDER BY CASE COALESCE(moderation_status, 'approved')
          WHEN 'pending' THEN 0
          WHEN 'rejected' THEN 1
          ELSE 2
        END ASC,
        COALESCE(is_pinned, 0) DESC,
        sort_order ASC;`
    )
    .all() as Array<Record<string, unknown>>;

  const emptyFollows = new Set<string>();
  const allPosts = rows.map((row) => mapCommunityPostRow(row, '__admin__', emptyFollows, true));

  const counts = {
    all: allPosts.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    pendingComments: 0,
  };

  for (const post of allPosts) {
    const st = post.moderationStatus ?? 'approved';
    if (st === 'pending') counts.pending += 1;
    else if (st === 'rejected') counts.rejected += 1;
    else counts.approved += 1;
    if (post.comments.some((c) => c.moderationStatus === 'pending' || c.moderationStatus === 'rejected')) {
      counts.pendingComments += 1;
    }
  }

  const filtered = allPosts.filter((post) => {
    const st = post.moderationStatus ?? 'approved';
    if (statusFilter === 'pending' && st !== 'pending') return false;
    if (statusFilter === 'approved' && st !== 'approved') return false;
    if (statusFilter === 'rejected' && st !== 'rejected') return false;
    if (
      statusFilter === 'pending_comments' &&
      !post.comments.some((c) => c.moderationStatus === 'pending' || c.moderationStatus === 'rejected')
    ) {
      return false;
    }
    if (sourceFilter !== 'all' && (post.moderationSource ?? 'seed') !== sourceFilter) {
      return false;
    }
    if (q) {
      const hay = [
        post.title,
        post.content,
        post.author,
        post.city,
        post.tags.join(' '),
        post.moderationReason ?? '',
        ...post.comments.map((c) => `${c.author} ${c.content}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.json({ posts: filtered, counts });
});

adminRouter.post('/posts/:id/review', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (rawStatus !== 'approved' && rawStatus !== 'rejected' && rawStatus !== 'pending') {
    res.status(400).json({ error: '无效的审核状态，仅支持 approved / rejected / pending' });
    return;
  }
  const nextStatus: ModerationStatus = rawStatus;
  const reason =
    typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 200) : '';
  const notifyAuthor = req.body?.notifyAuthor !== false;
  const reviewedAt = formatChinaDateTime();

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;

    const finalReason =
      reason ||
      (nextStatus === 'approved'
        ? '管理员人工审核通过'
        : nextStatus === 'rejected'
          ? '内容不符合掌饭社区规范，暂不予展示'
          : '已退回待人工复核');

    db.prepare(
      `UPDATE community_posts
          SET moderation_status = ?,
              moderation_reason = ?,
              moderation_source = 'admin',
              reviewed_at = ?,
              reviewed_by = ?
        WHERE id = ?;`
    ).run(nextStatus, finalReason, reviewedAt, `admin:${adminUsername}`, id);

    // 若该帖关联大赛、公开展示且审核通过，补计参赛人数
    const challengeId = row.challenge_id ? String(row.challenge_id) : '';
    const authorId = String(row.author_id);
    if (challengeId && nextStatus === 'approved' && Number(row.is_private ?? 0) !== 1) {
      syncChallengeJoinIfApproved(db, authorId, challengeId);
    }

    const titleLabel = String(row.title || '').trim() || '你的社区作品';
    if (notifyAuthor && nextStatus !== 'pending') {
      pushNotificationToUser(db, authorId, {
        fromUser: '掌饭社区管理员',
        avatar: nextStatus === 'approved' ? '✅' : '🛡️',
        action:
          nextStatus === 'approved' ? '审核通过了你的作品：' : '驳回了你的作品展示申请：',
        targetTitle:
          nextStatus === 'approved'
            ? `${titleLabel}（已上线社区）`
            : `${titleLabel}（原因：${finalReason}）`,
        time: reviewedAt,
      });
    }

    writeAdminAuditLog(db, {
      adminUsername,
      action: `post_${nextStatus}`,
      targetType: 'post',
      targetId: id,
      targetTitle: titleLabel,
      detail: finalReason,
    });

    const refreshed = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    return mapCommunityPostRow(refreshed, '__admin__', new Set<string>(), true);
  });

  if (!updated) {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  res.json({ post: updated });
});

adminRouter.post(
  '/posts/:id/ai-review',
  adminAiReviewRateLimit,
  async (req: AdminAuthenticatedRequest, res, next) => {
    try {
      const adminUsername = getAdminUsername(req);
      const id = String(req.params.id);
      const row = getDb()
        .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
        .get(id) as Record<string, unknown> | undefined;
      if (!row) {
        res.status(404).json({ error: '帖子不存在' });
        return;
      }

      const tags = safeJsonParse<string[]>(row.tags_json, []);
      const moderation = await moderatePostContent({
        title: String(row.title ?? ''),
        content: String(row.content ?? ''),
        tags,
        hasImage: Boolean(row.image_url),
        author: String(row.author ?? ''),
      });
      const reviewedAt = formatChinaDateTime();
      const reviewedBy =
        moderation.source === 'ai' ? `ai:${moderation.model}` : `system:${moderation.model}`;

      const updated = runTx((db) => {
        const current = db
          .prepare('SELECT id, author_id, challenge_id, title, is_private FROM community_posts WHERE id = ? LIMIT 1;')
          .get(id) as
          | { id: string; author_id: string; challenge_id?: string | null; title?: string; is_private?: number }
          | undefined;
        if (!current) return null;

        db.prepare(
          `UPDATE community_posts
              SET moderation_status = ?,
                  moderation_reason = ?,
                  moderation_source = ?,
                  ai_score = ?,
                  ai_risk_level = ?,
                  ai_labels_json = ?,
                  ai_model = ?,
                  reviewed_at = ?,
                  reviewed_by = ?
            WHERE id = ?;`
        ).run(
          moderation.status,
          moderation.reason,
          moderation.source,
          moderation.score,
          moderation.riskLevel,
          JSON.stringify(moderation.categories),
          moderation.model,
          reviewedAt,
          reviewedBy,
          id
        );

        if (moderation.status === 'approved' && current.challenge_id && Number(current.is_private ?? 0) !== 1) {
          syncChallengeJoinIfApproved(db, String(current.author_id), String(current.challenge_id));
        }

        writeAdminAuditLog(db, {
          adminUsername,
          action: 'post_ai_recheck',
          targetType: 'post',
          targetId: id,
          targetTitle: String(current.title || '未命名作品'),
          detail: `模型 ${moderation.model} 判定 ${moderation.status}（风险分 ${moderation.score}）：${moderation.reason}`,
        });

        const refreshed = db
          .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
          .get(id) as Record<string, unknown> | undefined;
        if (!refreshed) return null;
        return mapCommunityPostRow(refreshed, '__admin__', new Set<string>(), true);
      });

      if (!updated) {
        res.status(404).json({ error: '帖子不存在' });
        return;
      }

      res.json({ post: updated, moderation });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch('/posts/:id/pin', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const pinned = Boolean(req.body?.pinned);

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT id, title FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; title: string } | undefined;
    if (!row) return null;

    db.prepare('UPDATE community_posts SET is_pinned = ? WHERE id = ?;').run(pinned ? 1 : 0, id);
    writeAdminAuditLog(db, {
      adminUsername,
      action: pinned ? 'post_pin' : 'post_unpin',
      targetType: 'post',
      targetId: id,
      targetTitle: row.title || '未命名作品',
      detail: pinned ? '置顶至社区首位' : '取消置顶',
    });

    const refreshed = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    return mapCommunityPostRow(refreshed, '__admin__', new Set<string>(), true);
  });

  if (!updated) {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  res.json({ post: updated });
});

adminRouter.delete('/posts/:id', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 160)
      : '因违反社区规范已被管理员删除';

  const deleted = runTx((db) => {
    const row = db
      .prepare('SELECT id, author_id, title FROM community_posts WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; author_id: string; title: string } | undefined;
    if (!row) return false;

    db.prepare('DELETE FROM community_posts WHERE id = ?;').run(id);
    db.prepare("DELETE FROM favorites_likes WHERE category = 'notes' AND target_id = ?;").run(id);

    pushNotificationToUser(db, row.author_id, {
      fromUser: '掌饭社区管理员',
      avatar: '🛡️',
      action: '移除了你的社区作品：',
      targetTitle: `${row.title || '社区作品'}（原因：${reason}）`,
    });

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'post_delete',
      targetType: 'post',
      targetId: id,
      targetTitle: row.title || '未命名作品',
      detail: reason,
    });
    return true;
  });

  if (!deleted) {
    res.status(404).json({ error: '帖子不存在' });
    return;
  }
  res.json({ ok: true, id });
});

adminRouter.post('/posts/:id/comments/:commentId/review', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const postId = String(req.params.id);
  const commentId = String(req.params.commentId);
  const rawStatus = typeof req.body?.status === 'string' ? req.body.status.trim() : '';
  if (rawStatus !== 'approved' && rawStatus !== 'rejected') {
    res.status(400).json({ error: '无效的评论审核状态，仅支持 approved / rejected' });
    return;
  }
  const nextStatus: ModerationStatus = rawStatus;
  const reason =
    typeof req.body?.reason === 'string' && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 160)
      : nextStatus === 'approved'
        ? '管理员审核通过'
        : '评论内容不符合社区规范';
  const reviewedAt = formatChinaDateTime();

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(postId) as Record<string, unknown> | undefined;
    if (!row) return { error: '帖子不存在', status: 404 as const };

    const comments = safeJsonParse<PostComment[]>(row.comments_json, []);
    const target = comments.find((c) => c.id === commentId);
    if (!target) return { error: '评论不存在', status: 404 as const };

    const nextComments = comments.map((c) =>
      c.id === commentId
        ? {
            ...c,
            moderationStatus: nextStatus,
            moderationReason: reason,
            moderationSource: 'admin' as const,
            reviewedAt,
            reviewedBy: `admin:${adminUsername}`,
          }
        : c
    );
    db.prepare('UPDATE community_posts SET comments_json = ? WHERE id = ?;').run(
      JSON.stringify(nextComments),
      postId
    );

    if (target.authorId) {
      pushNotificationToUser(db, target.authorId, {
        fromUser: '掌饭社区管理员',
        avatar: nextStatus === 'approved' ? '✅' : '🛡️',
        action: nextStatus === 'approved' ? '审核通过了你的评论：' : '驳回了你的评论：',
        targetTitle: `${target.content.slice(0, 36)}（${reason}）`,
        time: reviewedAt,
      });
    }

    writeAdminAuditLog(db, {
      adminUsername,
      action: `comment_${nextStatus}`,
      targetType: 'comment',
      targetId: commentId,
      targetTitle: target.content.slice(0, 40),
      detail: `帖子 ${postId}：${reason}`,
    });

    const refreshed = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(postId) as Record<string, unknown>;
    return { post: mapCommunityPostRow(refreshed, '__admin__', new Set<string>(), true) };
  });

  if ('error' in updated && updated.error) {
    res.status(updated.status ?? 400).json({ error: updated.error });
    return;
  }
  res.json(updated);
});

adminRouter.delete('/posts/:id/comments/:commentId', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const postId = String(req.params.id);
  const commentId = String(req.params.commentId);

  const updated = runTx((db) => {
    const row = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(postId) as Record<string, unknown> | undefined;
    if (!row) return { error: '帖子不存在', status: 404 as const };

    const comments = safeJsonParse<PostComment[]>(row.comments_json, []);
    const target = comments.find((c) => c.id === commentId);
    if (!target) return { error: '评论不存在', status: 404 as const };

    const nextComments = comments.filter((c) => c.id !== commentId);
    db.prepare('UPDATE community_posts SET comments_json = ? WHERE id = ?;').run(
      JSON.stringify(nextComments),
      postId
    );

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'comment_delete',
      targetType: 'comment',
      targetId: commentId,
      targetTitle: target.content.slice(0, 40),
      detail: `删除来自 ${target.author} 的评论（帖子 ${postId}）`,
    });

    const refreshed = db
      .prepare('SELECT * FROM community_posts WHERE id = ? LIMIT 1;')
      .get(postId) as Record<string, unknown>;
    return { post: mapCommunityPostRow(refreshed, '__admin__', new Set<string>(), true) };
  });

  if ('error' in updated && updated.error) {
    res.status(updated.status ?? 400).json({ error: updated.error });
    return;
  }
  res.json(updated);
});

// ============================================================
// Challenges Management & Full-Site Contest Push
// ============================================================
adminRouter.get('/challenges', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM challenges ORDER BY sort_order ASC;')
    .all() as Array<Record<string, unknown>>;

  const postCounts = new Map<string, number>();
  const countRows = db
    .prepare(
      'SELECT challenge_id, COUNT(*) AS c FROM community_posts WHERE challenge_id IS NOT NULL GROUP BY challenge_id;'
    )
    .all() as Array<{ challenge_id: string; c: number }>;
  for (const r of countRows) {
    postCounts.set(String(r.challenge_id), Number(r.c ?? 0));
  }

  const challenges = rows.map((row) => {
    const item = mapChallengeRow(row);
    item.postCount = postCounts.get(item.id) ?? 0;
    return item;
  });

  res.json({ challenges });
});

adminRouter.post('/challenges', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 60) : '';
  const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 80) : '';
  const description =
    typeof body.description === 'string' ? body.description.trim().slice(0, 800) : '';
  const rules = typeof body.rules === 'string' ? body.rules.trim().slice(0, 800) : '';
  if (!title) {
    res.status(400).json({ error: '请输入大赛标题' });
    return;
  }

  const prizes = Array.isArray(body.prizes)
    ? (body.prizes as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 6)
    : typeof body.prizesText === 'string'
      ? body.prizesText
          .split(/[，,\n]+/)
          .map((x) => x.trim().slice(0, 60))
          .filter(Boolean)
          .slice(0, 6)
      : [];

  const isOfficial = body.isOfficial !== false;
  const author =
    typeof body.author === 'string' && body.author.trim()
      ? body.author.trim().slice(0, 40)
      : isOfficial
        ? '掌饭小厨官方'
        : '厨友共创';
  const art = (
    typeof body.art === 'string' && body.art.trim() ? body.art.trim() : 'chestnut-chicken'
  ) as FoodArtKind;
  const tag =
    typeof body.tag === 'string' && body.tag.trim()
      ? body.tag.trim().slice(0, 24)
      : isOfficial
        ? '官方大赛'
        : '厨友共创';
  const endDate =
    typeof body.endDate === 'string' && body.endDate.trim()
      ? body.endDate.trim().slice(0, 30)
      : '长期有效';
  const status: ChallengeStatus = body.status === 'offline' ? 'offline' : 'active';
  const pushNow = Boolean(body.pushNow) && status === 'active';
  const pushMessage =
    typeof body.pushMessage === 'string' ? body.pushMessage.trim().slice(0, 140) : '';

  const outcome = runTx((db) => {
    const minRow = db
      .prepare('SELECT COALESCE(MIN(sort_order), 0) AS m FROM challenges;')
      .get() as { m: number };
    const id = makeAdminId('ch');
    const now = formatChinaDateTime();

    db.prepare(
      `INSERT INTO challenges (
        id, created_by_user_id, title, subtitle, description, rules, is_official, author,
        participants, likes, prizes_json, art, tag, end_date, status, pushed_at, push_count, sort_order
      ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?);`
    ).run(
      id,
      title,
      subtitle || '掌饭官方厨艺企划',
      description || '欢迎带上你的拿手好菜或创意料理来参赛，赢取专属徽章与精选好礼！',
      rules || '带大赛话题发布作品照片与简短心得，按社区点赞与创意度评选。',
      isOfficial ? 1 : 0,
      author,
      JSON.stringify(prizes.length > 0 ? prizes : ['官方限定徽章', '首页精选推荐']),
      art,
      tag,
      endDate,
      status,
      pushNow ? now : null,
      pushNow ? 1 : 0,
      Number(minRow?.m ?? 0) - 1
    );

    let recipientCount = 0;
    if (pushNow) {
      const targetText = pushMessage ? `${title} · ${pushMessage}` : `${title}（${subtitle || endDate}）`;
      recipientCount = broadcastNotificationToAllUsers(db, {
        fromUser: '掌饭大赛官方推送',
        avatar: '🏆',
        action: '重磅新大赛上线，邀你参赛：',
        targetTitle: targetText,
        time: now,
      });

      const annId = makeAdminId('ann');
      db.prepare(
        `INSERT INTO site_announcements (
          id, title, content, kind, challenge_id, recipient_count, admin_username, created_at
        ) VALUES (?, ?, ?, 'challenge_push', ?, ?, ?, ?);`
      ).run(annId, `大赛推送：${title}`, targetText, id, recipientCount, adminUsername, now);
    }

    writeAdminAuditLog(db, {
      adminUsername,
      action: pushNow ? 'challenge_create_and_push' : 'challenge_create',
      targetType: 'challenge',
      targetId: id,
      targetTitle: title,
      detail: pushNow
        ? `发布大赛并推送给 ${recipientCount} 位用户`
        : `创建大赛（状态：${status}）`,
    });

    const row = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    return { challenge: mapChallengeRow(row), recipientCount };
  });

  res.status(201).json(outcome);
});

adminRouter.patch('/challenges/:id', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};

  const updated = runTx((db) => {
    const existing = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) return null;

    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 60)
        : String(existing.title);
    const subtitle =
      typeof body.subtitle === 'string'
        ? body.subtitle.trim().slice(0, 80)
        : String(existing.subtitle);
    const description =
      typeof body.description === 'string'
        ? body.description.trim().slice(0, 800)
        : String(existing.description);
    const rules =
      typeof body.rules === 'string' ? body.rules.trim().slice(0, 800) : String(existing.rules);
    const author =
      typeof body.author === 'string' && body.author.trim()
        ? body.author.trim().slice(0, 40)
        : String(existing.author);
    const isOfficial =
      typeof body.isOfficial === 'boolean'
        ? body.isOfficial
          ? 1
          : 0
        : Number(existing.is_official ?? 0);
    const art =
      typeof body.art === 'string' && body.art.trim() ? body.art.trim() : String(existing.art);
    const tag =
      typeof body.tag === 'string' && body.tag.trim()
        ? body.tag.trim().slice(0, 24)
        : String(existing.tag);
    const endDate =
      typeof body.endDate === 'string' && body.endDate.trim()
        ? body.endDate.trim().slice(0, 30)
        : String(existing.end_date);
    const status =
      body.status === 'offline' || body.status === 'active'
        ? body.status
        : String(existing.status ?? 'active');

    let prizesJson = String(existing.prizes_json ?? '[]');
    if (Array.isArray(body.prizes)) {
      const cleaned = (body.prizes as unknown[])
        .filter((x): x is string => typeof x === 'string')
        .map((x) => x.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 6);
      prizesJson = JSON.stringify(cleaned);
    }

    db.prepare(
      `UPDATE challenges
          SET title = ?, subtitle = ?, description = ?, rules = ?, is_official = ?,
              author = ?, prizes_json = ?, art = ?, tag = ?, end_date = ?, status = ?
        WHERE id = ?;`
    ).run(title, subtitle, description, rules, isOfficial, author, prizesJson, art, tag, endDate, status, id);

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'challenge_update',
      targetType: 'challenge',
      targetId: id,
      targetTitle: title,
      detail: `更新大赛信息（状态：${status}，截止：${endDate}）`,
    });

    const refreshed = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    return mapChallengeRow(refreshed);
  });

  if (!updated) {
    res.status(404).json({ error: '大赛不存在' });
    return;
  }
  res.json({ challenge: updated });
});

adminRouter.post('/challenges/:id/push', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const customMessage =
    typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 140) : '';

  const outcome = runTx((db) => {
    const existing = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown> | undefined;
    if (!existing) return { error: '大赛不存在', status: 404 as const };
    if (String(existing.status ?? 'active') === 'offline') {
      return { error: '该大赛当前已下线，请先重新上线后再推送', status: 400 as const };
    }

    const now = formatChinaDateTime();
    const title = String(existing.title);
    const subtitle = String(existing.subtitle || '');
    const targetTitle = customMessage
      ? `${title} · ${customMessage}`
      : `${title}${subtitle ? `（${subtitle}）` : ''}`;

    const recipientCount = broadcastNotificationToAllUsers(db, {
      fromUser: '掌饭大赛官方推送',
      avatar: '🏆',
      action: '精彩大赛进行中，快来打卡参赛：',
      targetTitle,
      time: now,
    });

    db.prepare(
      'UPDATE challenges SET pushed_at = ?, push_count = COALESCE(push_count, 0) + 1 WHERE id = ?;'
    ).run(now, id);

    const annId = makeAdminId('ann');
    db.prepare(
      `INSERT INTO site_announcements (
        id, title, content, kind, challenge_id, recipient_count, admin_username, created_at
      ) VALUES (?, ?, ?, 'challenge_push', ?, ?, ?, ?);`
    ).run(annId, `大赛推送：${title}`, targetTitle, id, recipientCount, adminUsername, now);

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'challenge_push',
      targetType: 'challenge',
      targetId: id,
      targetTitle: title,
      detail: `向 ${recipientCount} 位用户发送大赛推送通知`,
    });

    const refreshed = db
      .prepare('SELECT * FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as Record<string, unknown>;
    return {
      recipientCount,
      challenge: mapChallengeRow(refreshed),
      announcement: {
        id: annId,
        title: `大赛推送：${title}`,
        content: targetTitle,
        kind: 'challenge_push' as const,
        challengeId: id,
        recipientCount,
        adminUsername,
        createdAt: now,
      },
    };
  });

  if ('error' in outcome && outcome.error) {
    res.status(outcome.status ?? 400).json({ error: outcome.error });
    return;
  }
  res.json(outcome);
});

adminRouter.delete('/challenges/:id', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);

  const deleted = runTx((db) => {
    const row = db
      .prepare('SELECT id, title FROM challenges WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; title: string } | undefined;
    if (!row) return false;

    db.prepare('DELETE FROM challenges WHERE id = ?;').run(id);
    db.prepare('DELETE FROM challenge_joins WHERE challenge_id = ?;').run(id);
    db.prepare("DELETE FROM favorites_likes WHERE category = 'challenges' AND target_id = ?;").run(id);
    db.prepare('UPDATE community_posts SET challenge_id = NULL WHERE challenge_id = ?;').run(id);
    db.prepare('UPDATE drafts SET challenge_id = NULL WHERE challenge_id = ?;').run(id);

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'challenge_delete',
      targetType: 'challenge',
      targetId: id,
      targetTitle: row.title,
      detail: '永久删除大赛记录',
    });
    return true;
  });

  if (!deleted) {
    res.status(404).json({ error: '大赛不存在' });
    return;
  }
  res.json({ ok: true, id });
});

// ============================================================
// Users Governance
// ============================================================
adminRouter.get('/users', (req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';

  const rows = db
    .prepare(
      `SELECT u.id, u.username, u.created_at, COALESCE(u.is_banned, 0) AS is_banned,
              COALESCE(u.ban_reason, '') AS ban_reason,
              p.nickname, p.avatar_emoji, p.city, p.persona, p.diet_goal, p.onboarded,
              (SELECT COUNT(*) FROM community_posts cp WHERE cp.author_id = u.id) AS post_count,
              (SELECT COUNT(*) FROM check_ins ci WHERE ci.user_id = u.id) AS checkin_count,
              (SELECT COUNT(*) FROM fridge_items fi WHERE fi.user_id = u.id) AS fridge_count
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
        WHERE u.password_hash != '!locked-npc'
        ORDER BY u.created_at DESC;`
    )
    .all() as Array<Record<string, unknown>>;

  const users = rows
    .map((r) => ({
      id: String(r.id),
      username: String(r.username),
      nickname: r.nickname ? String(r.nickname) : String(r.username),
      avatarEmoji: r.avatar_emoji ? String(r.avatar_emoji) : '🍳',
      city: r.city ? String(r.city) : '未设置',
      persona: r.persona ? String(r.persona) : 'novice',
      dietGoal: r.diet_goal ? String(r.diet_goal) : '正常均衡',
      onboarded: Number(r.onboarded ?? 0) === 1,
      isBanned: Number(r.is_banned ?? 0) === 1,
      banReason: String(r.ban_reason ?? ''),
      postCount: Number(r.post_count ?? 0),
      checkinCount: Number(r.checkin_count ?? 0),
      fridgeCount: Number(r.fridge_count ?? 0),
      createdAt: String(r.created_at ?? ''),
      isDemo: String(r.id) === 'user-demo',
    }))
    .filter((u) => {
      if (status === 'banned' && !u.isBanned) return false;
      if (status === 'active' && u.isBanned) return false;
      if (q) {
        const hay = `${u.username} ${u.nickname} ${u.city} ${u.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  res.json({ users });
});

adminRouter.patch('/users/:id/ban', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const banned = Boolean(req.body?.banned);
  const reason =
    typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 160) : '';

  const outcome = runTx((db) => {
    const row = db
      .prepare("SELECT id, username FROM users WHERE id = ? AND password_hash != '!locked-npc' LIMIT 1;")
      .get(id) as { id: string; username: string } | undefined;
    if (!row) return null;

    const finalReason = banned ? reason || '违反社区使用规范' : '';
    db.prepare('UPDATE users SET is_banned = ?, ban_reason = ? WHERE id = ?;').run(
      banned ? 1 : 0,
      finalReason,
      id
    );

    writeAdminAuditLog(db, {
      adminUsername,
      action: banned ? 'user_ban' : 'user_unban',
      targetType: 'user',
      targetId: id,
      targetTitle: row.username,
      detail: banned ? `暂停账号使用（原因：${finalReason}）` : '恢复账号正常使用',
    });

    return { id, username: row.username, isBanned: banned, banReason: finalReason };
  }, { immediateFlush: true });

  if (!outcome) {
    res.status(404).json({ error: '用户不存在' });
    return;
  }
  res.json({ user: outcome });
});

adminRouter.post('/users/:id/reset-password', async (req: AdminAuthenticatedRequest, res, next) => {
  try {
    const adminUsername = getAdminUsername(req);
    const id = String(req.params.id);
    const newPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (newPassword.length < 4) {
      res.status(400).json({ error: '新密码长度至少 4 位' });
      return;
    }
    if (Buffer.byteLength(newPassword, 'utf8') > 72) {
      res.status(400).json({ error: '新密码过长（最多 72 字节）' });
      return;
    }

    const existing = getDb()
      .prepare("SELECT id, username FROM users WHERE id = ? AND password_hash != '!locked-npc' LIMIT 1;")
      .get(id) as { id: string; username: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: '用户不存在' });
      return;
    }

    const hash = await bcrypt.hash(newPassword, 10);
    runTx((db) => {
      db.prepare(
        'UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 0) + 1 WHERE id = ?;'
      ).run(hash, id);
      writeAdminAuditLog(db, {
        adminUsername,
        action: 'user_reset_password',
        targetType: 'user',
        targetId: id,
        targetTitle: existing.username,
        detail: '管理员重置了该用户登录密码',
      });
    }, { immediateFlush: true });

    res.json({ ok: true, id, username: existing.username });
  } catch (err) {
    next(err);
  }
});

// ============================================================
// Creatives & Seasonal Dishes Governance
// ============================================================
adminRouter.get('/creatives', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM creatives ORDER BY sort_order ASC;')
    .all() as Array<Record<string, unknown>>;
  const creatives = rows.map((row) => ({
    id: String(row.id),
    category: String(row.category),
    subCategory: row.sub_category ? String(row.sub_category) : undefined,
    title: String(row.title),
    author: String(row.author),
    authorAvatar: String(row.author_avatar),
    summary: String(row.summary),
    art: String(row.art),
    isPaid: Number(row.is_paid ?? 0) === 1,
    price: row.price !== null && row.price !== undefined ? Number(row.price) : undefined,
    likes: Number(row.likes ?? 0),
    learners: Number(row.learners ?? 0),
    tags: safeJsonParse<string[]>(row.tags_json, []),
    coverUrl: row.cover_url ? String(row.cover_url) : undefined,
    videoUrl: row.video_url ? String(row.video_url) : undefined,
  }));
  res.json({ creatives });
});

adminRouter.delete('/creatives/:id', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const deleted = runTx((db) => {
    const row = db
      .prepare('SELECT id, title FROM creatives WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; title: string } | undefined;
    if (!row) return false;
    db.prepare('DELETE FROM creatives WHERE id = ?;').run(id);
    db.prepare('DELETE FROM creative_unlocks WHERE creative_id = ?;').run(id);
    db.prepare("DELETE FROM favorites_likes WHERE category = 'creatives' AND target_id = ?;").run(id);
    writeAdminAuditLog(db, {
      adminUsername,
      action: 'creative_delete',
      targetType: 'creative',
      targetId: id,
      targetTitle: row.title,
      detail: '下架并删除创意配方',
    });
    return true;
  });
  if (!deleted) {
    res.status(404).json({ error: '创意配方不存在' });
    return;
  }
  res.json({ ok: true, id });
});

adminRouter.get('/seasonal', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM seasonal_dishes ORDER BY sort_order ASC;')
    .all() as Array<Record<string, unknown>>;
  const seasonalDishes = rows.map((row) => ({
    id: String(row.id),
    city: String(row.city),
    season: String(row.season),
    seasonKey: row.season_key ? String(row.season_key) : undefined,
    name: String(row.name),
    description: String(row.description),
    isOfficial: Number(row.is_official ?? 0) === 1,
    author: row.author ? String(row.author) : undefined,
    art: String(row.art),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
    tags: safeJsonParse<string[]>(row.tags_json, []),
    likes: Number(row.likes ?? 0),
    commentCount: safeJsonParse<unknown[]>(row.comments_json, []).length,
  }));
  res.json({ seasonalDishes });
});

adminRouter.delete('/seasonal/:id', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const id = String(req.params.id);
  const deleted = runTx((db) => {
    const row = db
      .prepare('SELECT id, name FROM seasonal_dishes WHERE id = ? LIMIT 1;')
      .get(id) as { id: string; name: string } | undefined;
    if (!row) return false;
    db.prepare('DELETE FROM seasonal_dishes WHERE id = ?;').run(id);
    db.prepare('DELETE FROM restaurants WHERE dish_id = ?;').run(id);
    db.prepare("DELETE FROM favorites_likes WHERE category = 'seasonal' AND target_id = ?;").run(id);
    writeAdminAuditLog(db, {
      adminUsername,
      action: 'seasonal_delete',
      targetType: 'seasonal',
      targetId: id,
      targetTitle: row.name,
      detail: '删除时令风味及其关联探店推荐',
    });
    return true;
  });
  if (!deleted) {
    res.status(404).json({ error: '时令风味不存在' });
    return;
  }
  res.json({ ok: true, id });
});

// ============================================================
// Site Announcements & Audit Logs
// ============================================================
adminRouter.get('/announcements', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const announcements: SiteAnnouncement[] = (
    db
      .prepare('SELECT * FROM site_announcements ORDER BY rowid DESC LIMIT 60;')
      .all() as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    title: String(row.title),
    content: String(row.content),
    kind: row.kind === 'challenge_push' ? 'challenge_push' : 'announcement',
    challengeId: row.challenge_id ? String(row.challenge_id) : undefined,
    recipientCount: Number(row.recipient_count ?? 0),
    adminUsername: String(row.admin_username),
    createdAt: String(row.created_at),
  }));
  res.json({ announcements });
});

adminRouter.post('/announcements', (req: AdminAuthenticatedRequest, res) => {
  const adminUsername = getAdminUsername(req);
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 60) : '';
  const content =
    typeof req.body?.content === 'string' ? req.body.content.trim().slice(0, 200) : '';
  if (!title || !content) {
    res.status(400).json({ error: '请填写公告标题和正文内容' });
    return;
  }

  const announcement = runTx((db) => {
    const now = formatChinaDateTime();
    const recipientCount = broadcastNotificationToAllUsers(db, {
      fromUser: '掌饭小厨官方公告',
      avatar: '📣',
      action: `${title}：`,
      targetTitle: content,
      time: now,
    });
    const id = makeAdminId('ann');
    db.prepare(
      `INSERT INTO site_announcements (
        id, title, content, kind, challenge_id, recipient_count, admin_username, created_at
      ) VALUES (?, ?, ?, 'announcement', NULL, ?, ?, ?);`
    ).run(id, title, content, recipientCount, adminUsername, now);

    writeAdminAuditLog(db, {
      adminUsername,
      action: 'announcement_broadcast',
      targetType: 'announcement',
      targetId: id,
      targetTitle: title,
      detail: `向 ${recipientCount} 位用户群发全站公告`,
    });

    return {
      id,
      title,
      content,
      kind: 'announcement' as const,
      recipientCount,
      adminUsername,
      createdAt: now,
    };
  });

  res.status(201).json({ announcement });
});

adminRouter.get('/audit-logs', (_req: AdminAuthenticatedRequest, res) => {
  const db = getDb();
  const logs: AdminAuditLog[] = (
    db
      .prepare('SELECT * FROM admin_audit_logs ORDER BY rowid DESC LIMIT 100;')
      .all() as Array<Record<string, unknown>>
  ).map((row) => ({
    id: String(row.id),
    adminUsername: String(row.admin_username),
    action: String(row.action),
    targetType: String(row.target_type),
    targetId: row.target_id ? String(row.target_id) : undefined,
    targetTitle: row.target_title ? String(row.target_title) : undefined,
    detail: String(row.detail ?? ''),
    createdAt: String(row.created_at),
  }));
  res.json({ logs });
});
