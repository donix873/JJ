import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
let db;
const ids = [
  "00000000-0000-0000-0000-000000000001",
  "00000000-0000-0000-0000-000000000002",
  "00000000-0000-0000-0000-000000000003",
  "00000000-0000-0000-0000-000000000004",
];
before(async () => {
  db = new PGlite();
  await db.exec(
    `create role anon; create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$; grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated; create publication supabase_realtime;`,
  );
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(migrations))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    await db.exec(await readFile(new URL(file, migrations), "utf8"));
  }
  for (const id of ids)
    await db.query("insert into auth.users values($1)", [id]);
  await db.query(
    "insert into participants values($1,1),($2,2)",
    ids.slice(0, 2),
  );
  await db.query("insert into administrators values($1)", [ids[2]]);
});
after(() => db.close());
async function as(n, fn) {
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    ids[n - 1] || "",
  ]);
  await db.exec("set role authenticated");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const state = () =>
  db.query("select protocol_state() as s").then((r) => r.rows[0].s);
const write = (stage, body, rev, gen = 1, submit = true) =>
  db
    .query("select write_answer($1,$2,$3,$4,$5) as a", [
      stage,
      body,
      rev,
      gen,
      submit,
    ])
    .then((r) => r.rows[0].a);
test("server protocol, isolation, expiry, retries, admin and full progression", async (t) => {
  await t.test(
    "outsiders cannot read state or call protected RPC",
    async () => {
      await as(4, async () => {
        await assert.rejects(state, /NOT_AUTHORIZED/);
        assert.equal(
          (await db.query("select * from experiment")).rows.length,
          0,
        );
        await assert.rejects(() => write(1, "x", 0), /NOT_AUTHORIZED/);
      });
    },
  );
  await t.test(
    "anonymous users cannot read or invoke the protocol",
    async () => {
      await db.exec("set role anon");
      try {
        await assert.rejects(state, /permission denied/);
        await assert.rejects(
          () => db.query("select * from public.answers"),
          /permission denied/,
        );
        await assert.rejects(
          () => db.query("select public.admin_control('final')"),
          /permission denied/,
        );
      } finally {
        await db.exec("reset role");
      }
    },
  );
  await t.test(
    "temporary tables cannot spoof membership or administrator authority",
    async () => {
      await as(4, async () => {
        await db.exec(
          "create temporary table participants(user_id uuid, number integer); create temporary table administrators(user_id uuid);",
        );
        try {
          await db.exec(
            "insert into pg_temp.participants values(auth.uid(),1); insert into pg_temp.administrators values(auth.uid());",
          );
          assert.equal(
            (await db.query("select public.is_member() member")).rows[0].member,
            false,
          );
          await assert.rejects(state, /NOT_AUTHORIZED/);
          await assert.rejects(
            () => db.query("select public.admin_control('final')"),
            /NOT_AUTHORIZED/,
          );
        } finally {
          await db.exec(
            "drop table pg_temp.participants; drop table pg_temp.administrators;",
          );
        }
      });
    },
  );
  let deadline;
  await t.test(
    "first member opens a shared 12-hour server timer which persists",
    async () => {
      await as(1, async () => {
        const s = await state();
        assert.equal(s.experiment.current_stage, 1);
        deadline = s.stages[0].deadline;
        assert.ok(
          Math.abs(
            Date.parse(deadline) - Date.parse(s.stages[0].opened_at) - 43200000,
          ) < 10,
        );
        assert.equal((await state()).stages[0].deadline, deadline);
      });
      await as(2, async () =>
        assert.equal((await state()).stages[0].deadline, deadline),
      );
    },
  );
  await t.test(
    "locked stages, empty answers and direct updates are rejected",
    async () => {
      await as(1, async () => {
        await assert.rejects(() => write(2, "bypass", 0), /LOCKED/);
        await assert.rejects(() => write(1, "  ", 0), /EMPTY_ANSWER/);
        await assert.rejects(() => write(1, "\n\t\r", 0), /EMPTY_ANSWER/);
        await assert.rejects(() => write(null, "bypass", 0), /LOCKED/);
        await assert.rejects(() => write(1, "bypass", 0, null), /RESET/);
        await assert.rejects(
          () => write(1, "x".repeat(20001), 0),
          /INVALID_ANSWER/,
        );
        await assert.rejects(
          () => db.exec("update experiment set current_stage=3"),
          /permission denied/,
        );
        await assert.rejects(
          () =>
            db.exec(
              "insert into answers(user_id,stage,body) values(auth.uid(),1,'bypass')",
            ),
          /permission denied/,
        );
        await assert.rejects(
          () => db.query("select admin_control('final')"),
          /NOT_AUTHORIZED/,
        );
      });
    },
  );
  await t.test(
    "draft saved with revision, stale tabs cannot overwrite it, peer cannot read it",
    async () => {
      await as(1, async () => {
        assert.equal(
          (await write(1, "Private thought", 0, 1, false)).outcome,
          "saved",
        );
        assert.equal((await state()).answers[0].body, "Private thought");
        await assert.rejects(
          () => write(1, "null revision overwrite", null, 1, false),
          /CONFLICT/,
        );
        assert.equal((await state()).answers[0].body, "Private thought");
        await assert.rejects(
          () => write(1, "stale text", 0, 1, false),
          /CONFLICT/,
        );
      });
      await as(2, async () => {
        assert.equal((await db.query("select * from answers")).rows.length, 0);
        assert.equal((await state()).answers.length, 0);
        assert.equal(
          (await db.query("select * from participants")).rows.length,
          1,
        );
      });
    },
  );
  await t.test(
    "first rejection is persisted independently, retry accepts once",
    async () => {
      await as(1, async () => {
        assert.equal((await write(1, "First answer", 1)).outcome, "story");
        const s = await state();
        assert.equal(s.answers[0].accepted_at, null);
        assert.equal(s.answers[0].first_event_seen, true);
        assert.equal(s.progress.length, 0);
        assert.equal(
          (await write(1, "Considered answer", 2)).outcome,
          "accepted",
        );
        const acceptedRetry = await write(1, "Retry", 2);
        assert.equal(acceptedRetry.outcome, "accepted");
        assert.equal(acceptedRetry.answer.body, "Considered answer");
        assert.equal((await state()).experiment.current_stage, 1);
      });
      await as(2, async () => {
        assert.equal((await write(1, "My first thought", 0)).outcome, "story");
        assert.equal((await state()).experiment.current_stage, 1);
        assert.equal(
          (await write(1, "My second thought", 1)).outcome,
          "accepted",
        );
        assert.equal((await state()).experiment.current_stage, 2);
      });
    },
  );
  await t.test(
    "stage advances once and only when both participants finish",
    async () => {
      for (const stage of [2, 3]) {
        await as(1, async () => {
          assert.equal(
            (await write(stage, "First participant", 0)).outcome,
            "accepted",
          );
          assert.equal((await state()).experiment.current_stage, stage);
          assert.equal((await state()).experiment.final_open, false);
        });
        await as(2, async () => {
          assert.equal(
            (await write(stage, "Second participant", 0)).outcome,
            "accepted",
          );
          const s = await state();
          assert.equal(s.experiment.current_stage, Math.min(3, stage + 1));
          assert.equal(s.experiment.final_open, stage === 3);
          assert.equal(s.progress.length, stage * 2);
        });
      }
    },
  );
  await t.test(
    "admin can reset to one minute, invalidate stale writes and force final",
    async () => {
      await as(3, () => db.query("select admin_control('reset',60)"));
      await as(1, async () => {
        const s = await state();
        assert.equal(s.experiment.generation, 2);
        assert.equal(s.answers.length, 0);
        assert.equal(s.progress.length, 0);
        assert.ok(
          Math.abs(
            Date.parse(s.stages[0].deadline) -
              Date.parse(s.stages[0].opened_at) -
              60000,
          ) < 10,
        );
        await assert.rejects(() => write(1, "old generation", 0), /RESET/);
      });
      await db.exec(
        "update stages set deadline=clock_timestamp()-interval '1 second' where number=1",
      );
      await as(1, () =>
        assert.rejects(() => write(1, "Too late", 0, 2), /EXPIRED/),
      );
      await as(3, () => db.query("select admin_control('final')"));
      await as(2, async () =>
        assert.equal((await state()).experiment.final_open, true),
      );
      await as(3, () => db.query("select admin_control('reset',43200)"));
      await as(3, () => db.query("select admin_control('final')"));
      await as(1, async () => {
        const s = await state();
        assert.equal(s.experiment.current_stage, 0);
        assert.equal(s.stages.length, 0);
        assert.equal(s.experiment.final_open, true);
      });
    },
  );
});

test("administrator adjusts remaining time while preserving answers and stage history", async () => {
  await as(3, () => db.query("select admin_control('reset',43200)"));
  const initial = await as(1, state);
  const generation = initial.experiment.generation;
  await as(1, () => write(1, "Existing draft", 0, generation, false));
  await as(1, () =>
    assert.rejects(
      () => db.query("select admin_control('timer',60)"),
      /NOT_AUTHORIZED/,
    ),
  );
  for (const invalid of [null, 0, 604801]) {
    await as(3, () =>
      assert.rejects(
        () => db.query("select admin_control('timer',$1)", [invalid]),
        /INVALID_DURATION/,
      ),
    );
  }
  await as(3, () => db.query("select admin_control('timer',60)"));
  const adjusted = await as(1, state);
  assert.equal(adjusted.answers[0].body, "Existing draft");
  assert.equal(adjusted.answers[0].revision, 1);
  assert.equal(adjusted.experiment.generation, generation);
  assert.equal(adjusted.stages[0].opened_at, initial.stages[0].opened_at);
  const remaining =
    Date.parse(adjusted.stages[0].deadline) - Date.parse(adjusted.server_time);
  assert.ok(remaining > 58000 && remaining <= 60000);
  await db.exec(
    "update stages set deadline=clock_timestamp()-interval '1 second' where number=1",
  );
  await as(1, () =>
    assert.rejects(
      () => write(1, "After expiry", 1, generation, false),
      /EXPIRED/,
    ),
  );
  await as(3, () => db.query("select admin_control('timer',9000)"));
  assert.equal(
    (await as(1, () => write(1, "After extension", 1, generation, false)))
      .outcome,
    "saved",
  );
  const peer = await as(2, state);
  assert.equal(peer.experiment.duration_seconds, 9000);
  assert.equal(
    peer.stages[0].deadline,
    (await as(1, state)).stages[0].deadline,
  );
});
