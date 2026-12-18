// One-time acceptance check against the configured Supabase project.
// Run only before participants begin. The opt-in permits deleting test progress.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createServer } from "vite";
if (process.env.ALLOW_LIVE_RESET !== "1")
  throw new Error("Set ALLOW_LIVE_RESET=1 only for a fresh experiment");
const vite = await createServer({
  server: { host: "127.0.0.1", port: 3000, strictPort: true },
});
await vite.listen();
const proxyUrl = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
const proxy = proxyUrl
  ? { server: new URL(proxyUrl).origin, bypass: "localhost,127.0.0.1" }
  : undefined;
const browser = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  headless: true,
  proxy,
  args: ["--no-sandbox"],
});
const contexts = [];
try {
  for (let n = 1; n <= 3; n++) {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    contexts.push(context);
    const page = await context.newPage();
    // Skip decorative rendering during API checks, keep all Supabase transport real.
    await page.route("**/src/main.jsx", (route) =>
      route.fulfill({ contentType: "application/javascript", body: "" }),
    );
    page.on("requestfailed", (r) =>
      console.log(
        "Network failure",
        new URL(r.url()).hostname,
        r.failure()?.errorText,
      ),
    );
    console.log("Signing in session", n);
    await page.goto("http://127.0.0.1:3000");
    await page.evaluate(
      async ({ email, password }) => {
        const { supabase } = await import("/src/client.js");
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw Error(error.message);
      },
      {
        email:
          n < 3
            ? `participant00${n}@protocol.invalid`
            : process.env.ADMIN_EMAIL,
        password:
          n < 3
            ? process.env[`PARTICIPANT_00${n}_CODE`]
            : process.env.ADMIN_PASSWORD,
      },
    );
  }
  console.log("All sessions authenticated");
  const [one, two, admin] = contexts.map((c) => c.pages()[0]);
  const rpc = (page, name, args = {}) =>
    page.evaluate(
      async ({ name, args }) => {
        const { supabase } = await import("/src/client.js");
        const r = await supabase.rpc(name, args);
        if (r.error) throw Error(r.error.message);
        return r.data;
      },
      { name, args },
    );
  await rpc(admin, "admin_control", { p_action: "reset", p_seconds: 43200 });
  const state = await rpc(one, "protocol_state");
  assert.equal(state.experiment.current_stage, 1);
  const generation = state.experiment.generation;
  console.log("Checking Realtime");

  const events = (page) =>
    page.evaluate(async () => {
      window.liveEvents = [];
      const { supabase } = await import("/src/client.js");
      await new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(Error("Realtime subscription timeout")),
          15000,
        );
        window.probe = supabase
          .channel("acceptance-" + crypto.randomUUID())
          .on(
            "postgres_changes",
            { event: "UPDATE", schema: "public", table: "experiment" },
            (e) => window.liveEvents.push(e.new),
          )
          .subscribe((s) => {
            if (s === "SUBSCRIBED") {
              clearTimeout(timer);
              resolve();
            }
          });
      });
    });
  await Promise.all([events(one), events(two)]);
  const write = (page, stage, body, revision, submit = true) =>
    rpc(page, "write_answer", {
      p_stage: stage,
      p_body: body,
      p_revision: revision,
      p_generation: generation,
      p_submit: submit,
    });
  await write(one, 1, "Тексеру үшін сақталған жеке ой.", 0, false);
  await one.reload();
  assert.equal(
    (await rpc(one, "protocol_state")).answers[0].body,
    "Тексеру үшін сақталған жеке ой.",
  );
  assert.equal((await rpc(two, "protocol_state")).answers.length, 0);
  const privateRows = await two.evaluate(async () => {
    const { supabase } = await import("/src/client.js");
    return await supabase.from("answers").select("*");
  });
  assert.equal(privateRows.data.length, 0);
  const rejected = await two.evaluate(async () => {
    const { supabase } = await import("/src/client.js");
    const r = await supabase
      .from("experiment")
      .update({ current_stage: 3 })
      .eq("id", 1);
    return !!r.error;
  });
  assert.equal(rejected, true);
  await assert.rejects(() => write(one, 2, "Closed stage", 0), /LOCKED/);
  assert.equal((await write(one, 1, "Бірінші жауап.", 1)).outcome, "story");
  assert.equal((await write(two, 1, "Екінші жауап.", 0)).outcome, "story");
  assert.equal(
    (await write(one, 1, "Ойластырылған жауап.", 2)).outcome,
    "accepted",
  );
  assert.equal((await rpc(one, "protocol_state")).experiment.current_stage, 1);
  assert.equal(
    (await write(two, 1, "Басқа ойластырылған жауап.", 1)).outcome,
    "accepted",
  );
  await two.waitForFunction(
    () => window.liveEvents.some((e) => e.current_stage === 2),
    {},
    { timeout: 15000 },
  );
  for (const stage of [2, 3]) {
    await Promise.all([
      write(one, stage, "Жеке ой " + stage, 0),
      write(two, stage, "Екінші жеке ой " + stage, 0),
    ]);
    assert.equal(
      (await rpc(one, "protocol_state")).experiment.current_stage,
      Math.min(3, stage + 1),
    );
  }
  assert.equal((await rpc(one, "protocol_state")).experiment.final_open, true);
  assert.equal((await rpc(two, "protocol_state")).experiment.final_open, true);
  await one.unroute("**/src/main.jsx");
  await two.unroute("**/src/main.jsx");
  await Promise.all([one.reload(), two.reload()]);
  await Promise.all([
    one.getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" }).waitFor(),
    two.getByRole("button", { name: "НӘТИЖЕНІ КӨРУ" }).waitFor(),
  ]);
  await one.context().close();
  await two.context().close();
  await rpc(admin, "admin_control", { p_action: "reset", p_seconds: 43200 });
  console.log(
    "PASS: real Supabase Auth in separate browser sessions, saved draft reload, RLS privacy, direct writes blocked, locked stage, independent story events, concurrent submissions, all stages, final, and actual WebSocket Realtime event delivery.",
  );
} finally {
  await browser.close();
  await vite.close();
}
