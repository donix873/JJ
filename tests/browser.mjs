// UI integration harness. Auth/transport are test doubles; RPCs execute the real migration.
// This does not certify hosted Supabase Auth, WebSockets, or cross-city connectivity.
import { chromium } from "playwright";
import { createServer } from "vite";
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
process.env.VITE_SUPABASE_URL = "http://127.0.0.1:54321";
process.env.VITE_SUPABASE_ANON_KEY = "test-public-key";
const server = await createServer({
  server: { port: 3001, strictPort: true, host: "127.0.0.1" },
});
await server.listen();
const db = new PGlite();
const ids = [1, 2, 3].map((n) => `00000000-0000-0000-0000-00000000000${n}`);
await db.exec(
  `create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub',true)::uuid$$;grant usage on schema auth to authenticated;create publication supabase_realtime;`,
);
for (const file of (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
}
for (const id of ids) await db.query("insert into auth.users values($1)", [id]);
await db.query("insert into participants values($1,1),($2,2)", ids.slice(0, 2));
await db.query("insert into administrators values($1)", [ids[2]]);
let queue = Promise.resolve();
function serial(fn) {
  const result = queue.then(fn);
  queue = result.catch(() => {});
  return result;
}
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
});
const errors = [];
async function context(number, mobile = false) {
  const c = await browser.newContext({
    viewport: mobile
      ? { width: 393, height: 851 }
      : { width: 1440, height: 1000 },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: "reduce",
  });
  const connection = { offline: false, writes: 0 };
  await c.routeWebSocket("**/realtime/**", () => {});
  await c.route("http://127.0.0.1:54321/**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("/write_answer"))
      connection.writes++;
    if (connection.offline) return route.abort();
    const req = route.request(),
      url = new URL(req.url());
    const body = req.postDataJSON() || {};
    let result;
    try {
      if (url.pathname.includes("/auth/v1/token")) {
        result = {
          access_token: `test-${number}`,
          refresh_token: `refresh-${number}`,
          token_type: "bearer",
          expires_in: 3600,
          user: {
            id: ids[number - 1],
            email: body.email,
            aud: "authenticated",
            role: "authenticated",
          },
        };
      } else if (url.pathname.includes("/auth/v1/logout"))
        return route.fulfill({ status: 204 });
      else if (url.pathname.includes("/rest/v1/rpc/")) {
        result = await serial(async () => {
          await db.query(
            "select set_config('request.jwt.claim.sub',$1,false)",
            [ids[number - 1]],
          );
          await db.exec("set role authenticated");
          try {
            if (url.pathname.endsWith("/protocol_state"))
              return (await db.query("select protocol_state() s")).rows[0].s;
            if (url.pathname.endsWith("/write_answer"))
              return (
                await db.query("select write_answer($1,$2,$3,$4,$5) s", [
                  body.p_stage,
                  body.p_body,
                  body.p_revision,
                  body.p_generation,
                  body.p_submit,
                ])
              ).rows[0].s;
            if (url.pathname.endsWith("/admin_control"))
              return (
                await db.query("select admin_control($1,$2)", [
                  body.p_action,
                  body.p_seconds,
                ])
              ).rows;
            throw Error("Unknown RPC");
          } finally {
            await db.exec("reset role");
          }
        });
      } else throw Error(url.pathname);
      await route.fulfill({ json: result });
    } catch (e) {
      await route.fulfill({ status: 400, json: { message: e.message } });
    }
  });
  const page = await c.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return { c, page, connection };
}
const visible = (p, text) =>
  p
    .getByText(text, { exact: true })
    .waitFor({ state: "visible", timeout: 20000 });
async function assertFits(p, screen) {
  const bounds = await p.evaluate(() => ({
    viewport: innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert.ok(
    bounds.document <= bounds.viewport && bounds.body <= bounds.viewport,
    `${screen} overflows horizontally: ${JSON.stringify(bounds)}`,
  );
  for (const control of await p
    .locator("button:visible, input:visible, textarea:visible, select:visible")
    .all()) {
    const box = await control.boundingBox();
    if (box)
      assert.ok(
        box.x >= -1 && box.x + box.width <= bounds.viewport + 1,
        `${screen}: visible control extends outside viewport`,
      );
  }
}
async function settleArtwork(p) {
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.geometry[data-ready="true"]').waitFor({ timeout: 15000 });
}
async function mobilePublicScreens(p, width) {
  await p.setViewportSize({ width, height: 851 });
  await p.goto("http://127.0.0.1:3001");
  await settleArtwork(p);
  await assertFits(p, `welcome ${width}`);
  await p.screenshot({
    path: `artifacts/welcome-mobile-${width}.png`,
    fullPage: true,
  });
  await p.locator(".site-menu summary").click();
  await p.getByRole("navigation", { name: "Негізгі мәзір" }).waitFor();
  await assertFits(p, `menu ${width}`);
  await p
    .getByRole("navigation")
    .getByRole("link", { name: "Хаттама туралы" })
    .click();
  assert.equal(new URL(p.url()).hash, "#protocol");
  assert.equal(await p.locator(".site-menu").getAttribute("open"), null);
  await p.locator(".site-menu summary").click();
  await p
    .getByRole("navigation")
    .getByRole("link", { name: "Эксперимент мәні" })
    .click();
  assert.equal(new URL(p.url()).hash, "#idea");
  await p.getByRole("button", { name: "Эксперимент ережелерін оқу" }).click();
  await p.locator(".rule-list").waitFor();
  await p.waitForFunction(() => scrollY < 5);
  assert.equal(new URL(p.url()).hash, "");
  await assertFits(p, `rules ${width}`);
  await p.screenshot({
    path: `artifacts/rules-mobile-${width}.png`,
    fullPage: true,
  });
  await p.getByRole("button", { name: "ЖАЛҒАСТЫРУ" }).click();
  await p.getByLabel("ЖЕКЕ КОД", { exact: true }).waitFor();
  await assertFits(p, `login ${width}`);
  await p.screenshot({
    path: `artifacts/login-mobile-${width}.png`,
    fullPage: true,
  });
}
async function login(p, n) {
  await p.goto("http://127.0.0.1:3001");
  await p.getByRole("button", { name: "ЭКСПЕРИМЕНТТІ БАСТАУ" }).click();
  await p.getByRole("button", { name: "ЖАЛҒАСТЫРУ" }).click();
  await p.getByRole("radio", { name: `PARTICIPANT 00${n}` }).check();
  await p.getByLabel("ЖЕКЕ КОД", { exact: true }).fill("test-fixture-only");
  await p.getByRole("button", { name: "ЖҮЙЕГЕ КІРУ" }).click();
  await p.locator("#answer").waitFor();
}
async function answer(p, body, first = false) {
  await p.locator("#answer").fill(body);
  await visible(p, "Сақталды");
  await p.getByRole("button", { name: "ЖАУАПТЫ ЖІБЕРУ" }).click();
  if (first) {
    await p.getByRole("alertdialog").waitFor();
    await p.getByRole("button", { name: "ОЙЛАНУДЫ ЖАЛҒАСТЫРУ" }).click();
    await p.reload();
    await p.locator("#answer").waitFor();
    assert.equal(await p.getByRole("alertdialog").count(), 0);
    await p.getByRole("button", { name: "ЖАУАПТЫ ЖІБЕРУ" }).click();
  }
}
try {
  await mkdir("artifacts", { recursive: true });
  const one = await context(1),
    two = await context(2, true);
  await one.page.goto("http://127.0.0.1:3001");
  await settleArtwork(one.page);
  await assertFits(one.page, "welcome desktop");
  await one.page.screenshot({
    path: "artifacts/welcome-desktop.png",
    fullPage: true,
  });
  for (const width of [360, 393]) await mobilePublicScreens(two.page, width);
  await two.page.goto("http://127.0.0.1:3001");
  await settleArtwork(two.page);
  await two.page.screenshot({
    path: "artifacts/welcome-mobile.png",
    fullPage: true,
  });
  await login(one.page, 1);
  await login(two.page, 2);
  await one.page.locator("#answer").fill("Бірінші жеке ой.");
  await visible(one.page, "Сақталды");
  await one.page.reload();
  await one.page.locator("#answer").waitFor();
  assert.equal(
    await one.page.locator("#answer").inputValue(),
    "Бірінші жеке ой.",
  );
  assert.equal(await two.page.locator("#answer").inputValue(), "");
  await one.page.getByRole("button", { name: "ШЫҒУ" }).click();
  await login(one.page, 1);
  assert.equal(
    await one.page.locator("#answer").inputValue(),
    "Бірінші жеке ой.",
  );
  one.connection.offline = true;
  await one.page.locator("#answer").fill("Байланыстан кейін сақталатын ой.");
  await visible(one.page, "Сақтау орындалмады");
  one.connection.offline = false;
  await visible(one.page, "Сақталды");
  await one.page.screenshot({
    path: "artifacts/dashboard-desktop.png",
    fullPage: true,
  });
  for (const width of [360, 393]) {
    await two.page.setViewportSize({ width, height: 851 });
    await assertFits(two.page, `dashboard ${width}`);
    await two.page.screenshot({
      path: `artifacts/dashboard-mobile-${width}.png`,
      fullPage: true,
    });
  }
  await two.page.screenshot({
    path: "artifacts/dashboard-mobile.png",
    fullPage: true,
  });
  assert.equal(
    await two.page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await answer(one.page, "Қайта ойластырылған жауап.", true);
  await visible(one.page, "Екінші қатысушының жауабы күтілуде...");
  await answer(two.page, "Екінші қатысушының жауабы.", true);
  for (const stage of [2, 3]) {
    for (const p of [one.page, two.page])
      await p
        .locator(".question .eyebrow")
        .filter({ hasText: stage === 2 ? "II КЕЗЕҢ" : "III КЕЗЕҢ" })
        .waitFor({ timeout: 20000 });
    await Promise.all([
      answer(one.page, `Жеке жауап ${stage}.`),
      answer(two.page, `Басқа жеке жауап ${stage}.`),
    ]);
  }
  for (const p of [one.page, two.page]) {
    await p
      .getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" })
      .waitFor({ timeout: 20000 });
    await p.getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" }).click();
    await p.getByRole("button", { name: "ЖАЛҒАСТЫРУ" }).click();
    await visible(p, "PROTOCOL 002: LOCKED");
  }
  await one.page.getByRole("button", { name: "ШЫҒУ" }).click();
  await one.page.reload();
  await one.page.getByRole("button", { name: "ЭКСПЕРИМЕНТТІ БАСТАУ" }).click();
  await one.page.getByRole("button", { name: "ЖАЛҒАСТЫРУ" }).click();
  await one.page.getByRole("radio", { name: "PARTICIPANT 001" }).check();
  await one.page
    .getByLabel("ЖЕКЕ КОД", { exact: true })
    .fill("test-fixture-only");
  await one.page.getByRole("button", { name: "ЖҮЙЕГЕ КІРУ" }).click();
  await one.page.getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" }).waitFor();
  await one.page.reload();
  await one.page.getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" }).waitFor();
  // Exercise stale-tab and expired-draft regressions with actual server RPCs.
  await one.c.close();
  await two.c.close();
  async function resetExperiment() {
    await serial(async () => {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        ids[2],
      ]);
      await db.exec("set role authenticated");
      try {
        await db.query("select admin_control('reset',43200)");
      } finally {
        await db.exec("reset role");
      }
    });
  }
  await resetExperiment();
  const stale = await context(1),
    writer = await context(1);
  await login(stale.page, 1);
  await stale.page.locator("#answer").fill("Алғашқы ой.");
  await visible(stale.page, "Сақталды");
  await stale.page.getByRole("button", { name: "ЖАУАПТЫ ЖІБЕРУ" }).click();
  await stale.page.getByRole("alertdialog").waitFor();
  await stale.page.getByRole("button", { name: "ОЙЛАНУДЫ ЖАЛҒАСТЫРУ" }).click();
  await login(writer.page, 1);
  stale.connection.offline = true;
  await stale.page.locator("#answer").fill("Қабылданбаған жергілікті өзгеріс.");
  await visible(stale.page, "Сақтау орындалмады");
  await answer(writer.page, "Басқа терезеде қабылданған жауап.");
  await visible(writer.page, "Екінші қатысушының жауабы күтілуде...");
  stale.connection.offline = false;
  await visible(
    stale.page,
    "Жауап басқа терезеде қабылданған. Қабылданған нұсқа көрсетілді.",
  );
  assert.equal(
    await stale.page.locator("#answer").inputValue(),
    "Басқа терезеде қабылданған жауап.",
  );
  await stale.c.close();
  await writer.c.close();
  await resetExperiment();
  const expired = await context(1);
  await login(expired.page, 1);
  expired.connection.offline = true;
  await expired.page
    .locator("#answer")
    .fill("Уақыт біткенге дейін сақталмаған мәтін.");
  await visible(expired.page, "Сақтау орындалмады");
  await serial(() =>
    db.exec(
      "update stages set deadline=clock_timestamp()-interval '1 second' where number=1",
    ),
  );
  expired.connection.offline = false;
  await visible(expired.page, "Уақыт аяқталды. Жауап жіберу жабық.");
  const stoppedAt = expired.connection.writes;
  await expired.page.waitForTimeout(6000);
  assert.equal(
    expired.connection.writes,
    stoppedAt,
    "Expired writes must stop retrying",
  );
  expired.page.once("dialog", async (dialog) => {
    assert.equal(dialog.type(), "confirm");
    assert.match(dialog.message(), /Сақталмаған өзгерістер/);
    await dialog.accept();
  });
  await expired.page.getByRole("button", { name: "ШЫҒУ" }).click();
  await expired.page.getByRole("button", { name: "ЖҮЙЕГЕ КІРУ" }).waitFor();
  await expired.c.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS: two isolated browser sessions, saved drafts, reload, sign out/in, failed save recovery, one-time story, polling fallback, simultaneous UI submission, all stages, final persistence, menu anchor navigation, 360/393px welcome/rules/login/dashboard overflow and visible controls, real WebGL scene, stale-tab accepted answer reconciliation, stopped retries after expiry and explicit discard on logout, no uncaught exceptions. Auth and transport were simulated.",
  );
} finally {
  await browser.close();
  await server.close();
  await db.close();
}
