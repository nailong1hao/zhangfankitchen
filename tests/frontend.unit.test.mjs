import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  classifyStaticHandPose,
  HandGestureEngine,
} from '../frontend/src/services/handGestureEngine.ts';

/**
 * 构造标准 21 关键点合成手部骨架（归一化 0~1 图像坐标，y 向下增大）
 */
function buildHandLandmarks({
  cx = 0.5,
  cy = 0.6,
  palm = 0.2,
  fingers = { index: 'extended', middle: 'extended', ring: 'extended', pinky: 'extended' },
  thumb = 'extended',
} = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  // 0: wrist
  lm[0] = { x: cx, y: cy + palm * 0.65, z: 0 };

  // MCP joints (5, 9, 13, 17)
  const mcps = [
    [5, cx - palm * 0.36, cy - palm * 0.35],
    [9, cx - palm * 0.1, cy - palm * 0.35],
    [13, cx + palm * 0.14, cy - palm * 0.32],
    [17, cx + palm * 0.36, cy - palm * 0.26],
  ];
  for (const [idx, x, y] of mcps) {
    lm[idx] = { x, y, z: 0 };
  }

  const placeFinger = (mcpIdx, pipIdx, dipIdx, tipIdx, state) => {
    const mcp = lm[mcpIdx];
    if (state === 'extended') {
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.45, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y - palm * 0.78, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y - palm * 1.1, z: 0 };
    } else {
      // curled inward towards palm center / wrist
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.22, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y + palm * 0.08, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y + palm * 0.24, z: 0 };
    }
  };

  placeFinger(5, 6, 7, 8, fingers.index);
  placeFinger(9, 10, 11, 12, fingers.middle);
  placeFinger(13, 14, 15, 16, fingers.ring);
  placeFinger(17, 18, 19, 20, fingers.pinky);

  // Thumb (1, 2, 3, 4)
  lm[1] = { x: cx - palm * 0.3, y: cy + palm * 0.3, z: 0 };
  lm[2] = { x: cx - palm * 0.45, y: cy + palm * 0.05, z: 0 };
  if (thumb === 'extended') {
    lm[3] = { x: cx - palm * 0.72, y: cy - palm * 0.15, z: 0 };
    lm[4] = { x: cx - palm * 0.96, y: cy - palm * 0.35, z: 0 };
  } else if (thumb === 'down') {
    lm[3] = { x: cx - palm * 0.48, y: cy + palm * 0.25, z: 0 };
    lm[4] = { x: cx - palm * 0.48, y: cy + palm * 0.62, z: 0 };
  } else {
    // tucked / fist
    lm[3] = { x: cx - palm * 0.28, y: cy - palm * 0.08, z: 0 };
    lm[4] = { x: cx - palm * 0.12, y: cy - palm * 0.05, z: 0 };
  }

  return lm;
}

function createFakeVideo(currentTimeRef) {
  return {
    get currentTime() {
      return currentTimeRef.value;
    },
    readyState: 4,
    videoWidth: 640,
    videoHeight: 480,
  };
}

describe('HandGestureEngine Geometry & State Machine Unit Tests', () => {
  test('classifyStaticHandPose accurately identifies open_palm, closed_fist, point_up, thumb_down and rejects invalid input', () => {
    assert.equal(classifyStaticHandPose([]), null);
    assert.equal(classifyStaticHandPose(buildHandLandmarks({ palm: 0.02 })), null);

    const openPalm = classifyStaticHandPose(buildHandLandmarks());
    assert.equal(openPalm?.kind, 'open_palm');

    const fist = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(fist?.kind, 'closed_fist');

    const pointUp = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(pointUp?.kind, 'point_up');

    const thumbDown = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'down',
      })
    );
    assert.equal(thumbDown?.kind, 'thumb_down');
  });

  test('detectForVideo debounces static hold, triggers once, respects cooldown, and detects mirrored left/right swipes', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 200,
      cooldownMs: 800,
      mirrorX: true,
    });

    let currentLandmarks = [];
    engine.landmarker = {
      detectForVideo() {
        return {
          landmarks: currentLandmarks.length ? [currentLandmarks] : [],
          handedness: [[{ displayName: 'Right' }]],
        };
      },
      close() {},
    };

    const ct = { value: 0.1 };
    const video = createFakeVideo(ct);
    const palmPose = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    currentLandmarks = palmPose;

    // Frame 1..3 before 200ms -> pendingPose only
    let res = engine.detectForVideo(video, 1000);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    ct.value = 0.2;
    res = engine.detectForVideo(video, 1100);
    assert.equal(res.triggeredGesture, null);

    // Frame at 1250ms (250ms held >= 200ms, 3 frames) -> triggers open_palm!
    ct.value = 0.3;
    res = engine.detectForVideo(video, 1250);
    assert.equal(res.triggeredGesture?.kind, 'open_palm');

    // Immediately after within cooldown -> must NOT trigger
    ct.value = 0.4;
    res = engine.detectForVideo(video, 1500);
    assert.equal(res.triggeredGesture, null);
    assert.ok(res.cooldownRemainingMs > 0);

    // After cooldown expires (t=2200), swipe right in mirrored camera coordinates means raw x decreases (0.7 -> 0.35)
    const xs = [0.7, 0.62, 0.52, 0.42, 0.34];
    let swipeTriggered = null;
    xs.forEach((x, idx) => {
      ct.value = 1.0 + idx * 0.05;
      currentLandmarks = buildHandLandmarks({ cx: x, cy: 0.55 });
      const r = engine.detectForVideo(video, 2200 + idx * 50);
      if (r.triggeredGesture) swipeTriggered = r.triggeredGesture;
    });
    assert.equal(swipeTriggered?.kind, 'swipe_right');

    // Fast opposite return-hand immediately after cooldown (t=3100 < 2400 + 1450) should be suppressed
    let reverseTriggered = null;
    const revXs = [0.34, 0.44, 0.54, 0.64, 0.72];
    revXs.forEach((x, idx) => {
      ct.value = 2.0 + idx * 0.05;
      currentLandmarks = buildHandLandmarks({ cx: x, cy: 0.55 });
      const r = engine.detectForVideo(video, 3100 + idx * 40);
      if (r.triggeredGesture) reverseTriggered = r.triggeredGesture;
    });
    assert.equal(reverseTriggered, null, 'Immediate return-hand swipe must be suppressed');
  });

  test('detectForVideo clears stale cached frame result when hand disappears or swipes on high-refresh displays', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 6,
      staticHoldMs: 300,
      cooldownMs: 800,
    });

    let currentLandmarks = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    engine.landmarker = {
      detectForVideo() {
        return {
          landmarks: currentLandmarks.length ? [currentLandmarks] : [],
          handedness: [[{ displayName: 'Right' }]],
        };
      },
      close() {},
    };

    const ct = { value: 1.0 };
    const video = createFakeVideo(ct);

    // Frame 1: hand detected with pendingPose
    const r1 = engine.detectForVideo(video, 1000);
    assert.equal(r1.handDetected, true);
    assert.equal(r1.pendingPose?.kind, 'open_palm');

    // Frame 2: new video frame where hand has left the view
    ct.value = 1.033;
    currentLandmarks = [];
    const r2 = engine.detectForVideo(video, 1033);
    assert.equal(r2.handDetected, false);
    assert.equal(r2.pendingPose, null);

    // Frame 3: high-refresh rAF tick on SAME video.currentTime -> MUST NOT resurrect stale pendingPose!
    const r3 = engine.detectForVideo(video, 1049);
    assert.equal(
      r3.handDetected,
      false,
      'Same-frame cache hit after hand disappears must report handDetected=false, not stale pendingPose'
    );
    assert.equal(r3.pendingPose, null);
  });

  test('reset() resets lastTriggeredAt so a fresh timestamp session does not get stuck in cooldown', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 200,
      cooldownMs: 900,
    });

    const pose = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    engine.landmarker = {
      detectForVideo() {
        return { landmarks: [pose], handedness: [[{ displayName: 'Right' }]] };
      },
      close() {},
    };

    const ct = { value: 5.0 };
    const video = createFakeVideo(ct);

    // Trigger gesture at t = 10000ms
    engine.detectForVideo(video, 9700);
    ct.value = 5.1;
    engine.detectForVideo(video, 9850);
    ct.value = 5.2;
    const triggered = engine.detectForVideo(video, 10000);
    assert.equal(triggered.triggeredGesture?.kind, 'open_palm');

    // Reset engine and start a fresh video timeline at t = 100ms
    engine.reset();
    ct.value = 0.1;
    const fresh = engine.detectForVideo(video, 100);
    assert.equal(
      fresh.cooldownRemainingMs,
      0,
      `After reset(), fresh timeline at t=100ms must have cooldownRemainingMs=0, got ${fresh.cooldownRemainingMs}`
    );
  });
});
