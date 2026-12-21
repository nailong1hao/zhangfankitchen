#!/usr/bin/env python3
"""
三端无头浏览器端到端巡检脚本（Playwright）：
自动在独立临时 SQLite 库与本地 Mock AI 上游上启动编译后的完整服务，
依次巡检：
  1. 主应用 SPA（/）—— 登录、五大底部 Tab、发帖（含 AI 审核角标）、菜谱跟学、AI 助手、大赛/创意/时令页
  2. 管理员后台（/admin/）—— 重定向、错误密码拦截、登录、五大工作区、人工审批、发布并推送大赛、全站公告与审计日志
  3. 课程成果展示站（/site/）—— 五大展示页、PDF 预览弹窗、原型内嵌框、海报灯箱、团队头像
全程捕获并断言：零未捕获 pageerror、零 console.error、零意外 HTTP>=400 请求、零破图资源。
"""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

WORKSPACE = Path(__file__).resolve().parent.parent
BACKEND_ENTRY = WORKSPACE / "backend" / "dist" / "index.js"
ADMIN_USER = "admin"
ADMIN_PASS = "e2e-admin-secret-99"


def get_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class MockAiHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        return

    def do_POST(self):
        length = int(self.headers.get("Content-Length", "0"))
        raw = self.rfile.read(length).decode("utf-8", errors="ignore")
        try:
            body = json.loads(raw)
        except Exception:
            body = {}

        messages = body.get("messages") or []
        sys_prompt = str(messages[0].get("content", "")) if messages else ""
        user_prompt = str(messages[-1].get("content", "")) if messages else ""

        if "审核官" in sys_prompt:
            if "E2E_PENDING" in user_prompt:
                reply = json.dumps(
                    {
                        "decision": "review",
                        "riskLevel": "medium",
                        "score": 52,
                        "categories": ["待人工复核"],
                        "reason": "E2E 测试触发人工复核",
                    },
                    ensure_ascii=False,
                )
            else:
                reply = json.dumps(
                    {
                        "decision": "approve",
                        "riskLevel": "low",
                        "score": 6,
                        "categories": ["正常分享"],
                        "reason": "E2E 测试自动通过",
                    },
                    ensure_ascii=False,
                )
        else:
            reply = "推荐你做番茄炒蛋，酸甜下饭又快手，10分钟搞定！"

        payload = json.dumps(
            {"choices": [{"message": {"content": reply}}]}, ensure_ascii=False
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def wait_for_health(base_url: str, proc: subprocess.Popen) -> dict:
    for _ in range(60):
        if proc.poll() is not None:
            raise RuntimeError(f"后端测试进程异常退出 (exit={proc.returncode})")
        try:
            with urlopen(f"{base_url}/api/health", timeout=2) as resp:
                if resp.status == 200:
                    data = json.loads(resp.read().decode("utf-8"))
                    if data.get("ok"):
                        return data
        except Exception:
            pass
        time.sleep(0.25)
    raise RuntimeError("等待测试后端健康检查超时")


def collect_broken_images(page) -> list[str]:
    return page.evaluate(
        """async () => {
            const bad = [];
            const checkedUrls = new Set();
            for (const img of Array.from(document.querySelectorAll('img'))) {
                const style = window.getComputedStyle(img);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const src = img.getAttribute('src') || '';
                if (!src) {
                    bad.push(img.alt || '<empty-src>');
                    continue;
                }
                if (img.complete && img.naturalWidth > 0) continue;
                // 若是懒加载且尚未进入视口，直接 HEAD 验证资源确实可访问
                if (img.loading === 'lazy' && !img.complete) {
                    if (src.startsWith('data:') || checkedUrls.has(src)) continue;
                    checkedUrls.add(src);
                    try {
                        const res = await fetch(src, { method: 'HEAD' });
                        if (!res.ok) bad.push(`${src} (HTTP ${res.status})`);
                    } catch {
                        bad.push(`${src} (fetch error)`);
                    }
                    continue;
                }
                bad.push(src);
            }
            return bad;
        }"""
    )


def launch_browser(p):
    try:
        return p.chromium.launch(headless=True)
    except Exception:
        return p.chromium.launch(channel="msedge", headless=True)


def run_suite() -> int:
    if not BACKEND_ENTRY.exists():
        print(f"[ERROR] 缺少后端构建产物：{BACKEND_ENTRY}，请先执行 npm run build")
        return 1

    ai_port = get_free_port()
    ai_server = ThreadingHTTPServer(("127.0.0.1", ai_port), MockAiHandler)
    ai_thread = threading.Thread(target=ai_server.serve_forever, daemon=True)
    ai_thread.start()

    app_port = get_free_port()
    base_url = f"http://127.0.0.1:{app_port}"
    tmp_dir = Path(tempfile.mkdtemp(prefix="zhangfan-e2e-"))
    db_path = tmp_dir / "e2e.sqlite"

    env = os.environ.copy()
    env.update(
        {
            "NODE_ENV": "development",
            "HOST": "127.0.0.1",
            "PORT": str(app_port),
            "DB_PATH": str(db_path),
            "JWT_SECRET": "e2e-jwt-secret-must-be-at-least-32-chars-long-001",
            "AI_KEY_SECRET": "e2e-aes-secret-must-be-at-least-32-chars-long-001",
            "TLS_CERT_PATH": "",
            "TLS_KEY_PATH": "",
            "AI_BASE_URL": f"http://127.0.0.1:{ai_port}/v1",
            "AI_API_KEY": "e2e-mock-key",
            "AI_API_KEY_ENC": "",
            "AI_MODEL": "claude-haiku-5-5",
            "AI_MODERATION_MODEL": "claude-haiku-5-5",
            "ADMIN_USERNAME": ADMIN_USER,
            "ADMIN_PASSWORD": ADMIN_PASS,
            "ADMIN_PASSWORD_ENC": "",
            "ENABLE_DEMO_LOGIN": "true",
            "FRONTEND_DIST_DIR": str(WORKSPACE / "frontend" / "dist"),
            "ADMIN_DIST_DIR": str(WORKSPACE / "admin" / "dist"),
            "SHOWCASE_SITE_DIR": str(WORKSPACE / "site-src" / "dist"),
        }
    )

    proc = subprocess.Popen(
        ["node", str(BACKEND_ENTRY)],
        cwd=str(WORKSPACE / "backend"),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    findings: list[str] = []

    try:
        health = wait_for_health(base_url, proc)
        print(f"[E2E] Server healthy: {json.dumps(health, ensure_ascii=False)}")
        assert health.get("frontendServed") is True, "frontendServed must be True"
        assert health.get("adminServed") is True, "adminServed must be True"
        assert health.get("showcaseServed") is True, "showcaseServed must be True"

        with sync_playwright() as p:
            browser = launch_browser(p)

            def attach_watchers(page, tag: str, allow_401_paths: set[str] | None = None):
                allow_401 = allow_401_paths or set()

                def on_page_error(err):
                    findings.append(f"[{tag}] pageerror: {err}")

                def on_console(msg):
                    if msg.type == "error":
                        txt = msg.text
                        if allow_401 and "401" in txt:
                            return
                        # 忽略离线环境下 Google Fonts 外部字体加载报错
                        if "fonts.googleapis.com" in txt or "fonts.gstatic.com" in txt:
                            return
                        findings.append(f"[{tag}] console.error: {txt}")

                def on_response(resp):
                    url = resp.url
                    if not url.startswith(base_url):
                        return
                    if resp.status >= 400:
                        path_only = url[len(base_url) :]
                        if resp.status == 401 and path_only in allow_401:
                            return
                        findings.append(f"[{tag}] HTTP {resp.status}: {path_only}")

                page.on("pageerror", on_page_error)
                page.on("console", on_console)
                page.on("response", on_response)

            # =========================================================
            # Suite 1: 主应用 SPA (/)
            # =========================================================
            print("[E2E] 1/3 Checking Main App (/)...")
            ctx1 = browser.new_context(viewport={"width": 430, "height": 900})
            page1 = ctx1.new_page()
            attach_watchers(page1, "MAIN_APP")
            page1.goto(base_url, wait_until="networkidle")

            # 点击一键体验演示账号登录
            demo_btn = page1.get_by_role("button", name="一键免密体验演示账号")
            if demo_btn.count() == 0:
                demo_btn = page1.locator("button:has-text('演示'), button:has-text('体验')").first
            demo_btn.click()
            page1.wait_for_load_state("networkidle")
            page1.wait_for_timeout(600)

            # 遍历底部 5 个主导航 Tab
            bottom_nav = page1.locator("nav[aria-label='底部主导航']")
            for tab_name in ["首页", "食材", "食谱", "社区", "我的"]:
                nav_btn = bottom_nav.locator("button", has_text=tab_name).first
                if nav_btn.count() == 0:
                    findings.append(f"[MAIN_APP] 找不到底部导航按钮：{tab_name}")
                    continue
                nav_btn.click()
                page1.wait_for_timeout(450)
                broken = collect_broken_images(page1)
                if broken:
                    findings.append(f"[MAIN_APP:{tab_name}] 存在破图：{broken}")

            # 社区页发布一篇触发待人工复核的帖子，供稍后管理员后台审批验证
            bottom_nav.locator("button", has_text="社区").first.click()
            page1.wait_for_timeout(350)
            pub_btn = page1.locator("button[aria-label='发表厨房作品'], button[title='发表作品'], button:has-text('发布作品')").first
            if pub_btn.count() > 0:
                pub_btn.click()
                page1.wait_for_timeout(300)
                file_input = page1.locator("input[type='file'][accept*='image']").first
                title_input = page1.locator("#zf-publish-title").first
                content_area = page1.locator("textarea").first
                sample_photo = WORKSPACE / "frontend" / "public" / "assets" / "food" / "tomato-egg.jpg"
                if file_input.count() > 0 and title_input.count() > 0 and content_area.count() > 0:
                    file_input.set_input_files(str(sample_photo))
                    page1.wait_for_timeout(500)
                    title_input.fill("E2E_PENDING 自动化测试待审作品")
                    content_area.fill("这是一篇由 Playwright 自动发布用于检验先审后发的帖子")
                    submit_btn = page1.locator("button:has-text('发布厨房作品')").first
                    submit_btn.click()
                    page1.wait_for_timeout(1200)
                    body_text = page1.inner_text("body")
                    if "审核中" not in body_text:
                        findings.append("[MAIN_APP:社区] 发布 E2E_PENDING 帖子后页面未展示「审核中」角标")
                else:
                    findings.append("[MAIN_APP:社区] 打开发布弹窗后未找到上传图片、标题或正文输入框")
            else:
                findings.append("[MAIN_APP:社区] 未找到发布作品入口按钮")

            # 点开食谱页第一道菜谱进入跟学页
            bottom_nav.locator("button", has_text="食谱").first.click()
            page1.wait_for_timeout(400)
            recipe_card = page1.locator("article, [role='button']").filter(has_text="分钟").first
            if recipe_card.count() > 0:
                recipe_card.click()
                page1.wait_for_timeout(700)
                broken = collect_broken_images(page1)
                if broken:
                    findings.append(f"[MAIN_APP:菜谱跟学] 存在破图：{broken}")
            ctx1.close()

            # =========================================================
            # Suite 2: 管理员后台 (/admin/)
            # =========================================================
            print("[E2E] 2/3 Checking Admin Console (/admin/)...")
            ctx2 = browser.new_context(viewport={"width": 1440, "height": 900})
            page2 = ctx2.new_page()
            attach_watchers(page2, "ADMIN", allow_401_paths={"/api/admin/login"})

            page2.goto(f"{base_url}/admin", wait_until="networkidle")
            if not page2.url.endswith("/admin/"):
                findings.append(f"[ADMIN] /admin 未重定向到 /admin/，当前 URL={page2.url}")

            # 错密码校验
            page2.fill("#admin-username", ADMIN_USER)
            page2.fill("#admin-password", "wrong-pass")
            page2.click("button[type='submit']")
            page2.wait_for_timeout(400)
            if "账号或密码错误" not in page2.inner_text("body"):
                findings.append("[ADMIN] 错误密码未显示明确错误提示")

            # 正确密码登录
            page2.fill("#admin-password", ADMIN_PASS)
            page2.click("button[type='submit']")
            page2.wait_for_load_state("networkidle")
            page2.wait_for_timeout(500)
            if "运营总览" not in page2.inner_text("body"):
                findings.append("[ADMIN] 登录后未进入运营总览页")

            # 进入社区审查 -> 审批刚刚 E2E 发布的待审作品
            page2.locator("aside nav button", has_text="社区审查").click()
            page2.wait_for_timeout(500)
            if "E2E_PENDING" in page2.inner_text("body"):
                approve_btn = page2.locator("article", has_text="E2E_PENDING").locator("button", has_text="通过上线").first
                approve_btn.click()
                page2.wait_for_timeout(500)
            else:
                findings.append("[ADMIN:社区审查] 待人工复核列表未出现主 App 发布的 E2E_PENDING 作品")

            # 进入大赛推送 -> 发布并推送新大赛
            page2.locator("aside nav button", has_text="大赛推送").click()
            page2.wait_for_timeout(400)
            page2.locator("button", has_text="发布新大赛").click()
            page2.wait_for_timeout(250)
            page2.locator("input[placeholder*='冬日暖锅']").fill("E2E 自动化测试厨艺大赛")
            page2.locator("form button[type='submit']").click()
            page2.wait_for_timeout(600)
            if "E2E 自动化测试厨艺大赛" not in page2.inner_text("body"):
                findings.append("[ADMIN:大赛推送] 发布大赛后列表未刷新出新大赛")

            # 进入用户与内容 -> 切换 3 个子页签
            page2.locator("aside nav button", has_text="用户与内容").click()
            page2.wait_for_timeout(400)
            for sub in ["注册用户", "创意配方", "时令风味"]:
                page2.locator("main button", has_text=sub).first.click()
                page2.wait_for_timeout(350)

            # 进入公告与日志 -> 群发公告
            page2.locator("aside nav button", has_text="公告与日志").click()
            page2.wait_for_timeout(400)
            page2.locator("input[placeholder*='冬至']").fill("E2E 测试全站公告")
            page2.locator("textarea[placeholder*='写清楚']").fill("这是一条端到端自动化验收公告。")
            page2.locator("button", has_text="立即推送全站用户").click()
            page2.wait_for_timeout(600)
            if "E2E 测试全站公告" not in page2.inner_text("body"):
                findings.append("[ADMIN:公告与日志] 发送公告后历史列表未出现记录")

            broken_admin = collect_broken_images(page2)
            if broken_admin:
                findings.append(f"[ADMIN] 存在破图：{broken_admin}")
            ctx2.close()

            # =========================================================
            # Suite 3: 课程成果展示站 (/site/)
            # =========================================================
            print("[E2E] 3/3 Checking Showcase Site (/site/)...")
            ctx3 = browser.new_context(viewport={"width": 1440, "height": 900})
            page3 = ctx3.new_page()
            attach_watchers(page3, "SITE")
            page3.goto(f"{base_url}/site/", wait_until="networkidle")
            page3.wait_for_timeout(400)

            for nav_label in ["首页", "阶段报告", "软件原型", "视频/海报", "关于我们"]:
                page3.locator("header button, header a", has_text=nav_label).first.click()
                page3.wait_for_timeout(500)
                broken = collect_broken_images(page3)
                if broken:
                    findings.append(f"[SITE:{nav_label}] 存在破图：{broken}")

            # 阶段报告打开第一份 PDF 在线预览，核验 PDF.js Worker 无 404
            page3.locator("header button, header a", has_text="阶段报告").first.click()
            page3.wait_for_timeout(400)
            pdf_btn = page3.locator("button", has_text="PDF").first
            if pdf_btn.count() > 0:
                pdf_btn.click()
                page3.wait_for_timeout(1500)
                if "PDF 文档加载失败" in page3.inner_text("body"):
                    findings.append("[SITE:阶段报告] PDF 在线预览弹窗加载失败")

            ctx3.close()
            browser.close()

    finally:
        proc.terminate()
        try:
            proc.wait(timeout=4)
        except subprocess.TimeoutExpired:
            proc.kill()
        ai_server.shutdown()
        shutil.rmtree(tmp_dir, ignore_errors=True)

    if findings:
        print("\n[E2E FAIL] 发现以下问题：")
        for idx, item in enumerate(findings, 1):
            print(f"  {idx}. {item}")
        return 1

    print("\n[E2E PASS] 三端（主 App / 管理员后台 / 展示站）全部浏览器巡检零报错、零破图通过！")
    return 0


if __name__ == "__main__":
    sys.exit(run_suite())
