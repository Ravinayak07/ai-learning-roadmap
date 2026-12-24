// Run from the repository root after building site-data.js. See supabase/README.md.
// No live accounts, network requests or production data are used.
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { dirname, join } = require("node:path");
const { chromium } = require("playwright");
const { PGlite } = require("@electric-sql/pglite");

const alice = "00000000-0000-4000-8000-00000000000a";
const bob = "00000000-0000-4000-8000-00000000000b";
const site = "https://roadmap.test/study/";
const api = "https://roadmap-test.supabase.co";

async function database(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${alice}'), ('${bob}');
    create function auth.uid() returns uuid language sql stable
      as $$ select current_setting('request.jwt.claim.sub', true)::uuid $$;
    grant usage on schema auth to authenticated, anon;
  `);
  await db.exec(readFileSync("supabase/progress.sql", "utf8"));
  return db;
}

async function sync(db, id, changes = {}, replace = false) {
  const result = await db.query("select public.sync_roadmap_progress($1, $2::jsonb, $3) as done",
    [id, JSON.stringify(changes), replace]);
  return result.rows[0].done;
}

test("anonymous requests are blocked and signed-in users can only modify their own checks", async (t) => {
  const db = await database(t);
  await db.exec("set role anon");
  await assert.rejects(sync(db, alice), /permission denied/);
  await assert.rejects(db.query("select * from public.roadmap_progress"), /permission denied/);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${alice}'`);
  await sync(db, alice, { A1: true });
  await assert.rejects(sync(db, bob, { A1: true }), /Wrong account/);
  await assert.rejects(sync(db, alice, { A1: "invalid" }), /Invalid checkmark/);
  await db.exec(`set request.jwt.claim.sub = '${bob}'`);
  assert.deepEqual((await db.query("select * from public.roadmap_progress")).rows, []);
  await assert.rejects(db.exec(`insert into public.roadmap_progress(user_id) values ('${alice}')`), /row-level security/);
  await sync(db, bob, { B1: true });
  assert.deepEqual(await sync(db, bob, { A3: true }, true), { A3: true });
  assert.deepEqual(await sync(db, bob, {}, true), {});
});

test("GitHub login, guest transfer, cross-device updates, failed save, logout and canceled login", async (t) => {
  const db = await database(t);
  await db.exec(`set role authenticated; set request.jwt.claim.sub = '${alice}'`);
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const sdk = join(dirname(require.resolve("@supabase/supabase-js")), "umd/supabase.js");
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  let offline = false, cancel = false;

  async function device() {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.href.startsWith(site)) {
        const file = url.pathname.slice("/study/".length) || "index.html";
        if (file === "site-data.js") {
          const config = { url: api, key: "sb_publishable_test" };
          return route.fulfill({ contentType: "application/javascript",
            body: readFileSync(file, "utf8") + "window.ROADMAP_SYNC = " + JSON.stringify(config) + ";" });
        }
        return route.fulfill({ path: file });
      }
      if (url.hostname === "cdn.jsdelivr.net") return route.fulfill({ path: sdk, headers });
      assert.equal(url.origin, api);
      if (request.method() === "OPTIONS") return route.fulfill({ headers });
      switch (url.pathname) {
        case "/auth/v1/authorize": {
          assert.equal(url.searchParams.get("provider"), "github");
          assert.equal(url.searchParams.get("redirect_to"), site);
          assert.equal(url.searchParams.get("code_challenge_method").toLowerCase(), "s256");
          const location = site + (cancel ? "?error=access_denied" : "?code=test");
          // A fresh navigation lets Playwright intercept the callback too.
          return route.fulfill({ contentType: "text/html", body: `<script>location.replace("${location}")</script>` });
        }
        case "/auth/v1/token":
          assert.equal(url.searchParams.get("grant_type"), "pkce");
          assert.ok(request.postDataJSON().code_verifier);
          return route.fulfill({ headers, json: {
            access_token: "session", refresh_token: "refresh", token_type: "bearer", expires_in: 3600,
            user: { id: alice, role: "authenticated", user_metadata: { user_name: "alice" } }
          } });
        case "/auth/v1/logout":
          assert.equal(url.searchParams.get("scope"), "local");
          return route.fulfill({ status: 204, headers });
        case "/rest/v1/rpc/sync_roadmap_progress": {
          assert.equal(request.headers().authorization, "Bearer session");
          if (offline) return route.fulfill({ status: 403, headers, json: { message: "Unavailable" } });
          const { account_id, changes, replace_all } = request.postDataJSON();
          return route.fulfill({ headers, json: await sync(db, account_id, changes, replace_all) });
        }
        default: throw new Error("Unexpected endpoint " + url.pathname);
      }
    });
    await page.goto(site + "#/route/agents");
    return page;
  }

  const synced = (page) => page.locator("#storage-note").filter({ hasText: "synced" }).waitFor();
  async function signIn(page) {
    await page.click("#account-btn");
    await page.click("#github-login");
    await synced(page);
    assert.equal(page.url(), site + "#/route/agents");
  }

  const first = await device(), second = await device();
  const lesson = '[data-id="AE-00"]';
  await first.click(lesson);
  await signIn(first);
  await first.click("#copy-guest");
  await synced(first);
  await first.keyboard.press("Escape");
  await signIn(second);
  assert.ok(await second.isChecked(lesson));
  await second.click('[data-id="AE-03"]');
  await synced(second);
  await first.click(lesson);
  await synced(first);
  assert.deepEqual(await sync(db, alice), { "AE-03": true });
  offline = true;
  await first.click('[data-id="AE-03"]');
  await first.waitForSelector("#account-btn[data-unsaved]");
  await first.reload();
  await first.waitForSelector("#account-btn[data-unsaved]");
  offline = false;
  await first.click("#account-btn");
  await first.click("#sync-now");
  await synced(first);
  assert.deepEqual(await sync(db, alice), {});
  await first.click("#sign-out");
  await first.waitForSelector("#account-dialog", { state: "hidden" });
  assert.ok(await first.isChecked(lesson));
  cancel = true;
  await first.click('[data-nav="skills"]');
  await first.click("#account-btn");
  await first.click("#github-login");
  await first.locator("#account-status").filter({ hasText: "didn’t finish" }).waitFor();
  assert.equal(first.url(), site + "#/skills");
  assert.ok(await first.isVisible(".ck-list"));
});
