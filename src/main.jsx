import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { configured, supabase, message } from "./client";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/silkscreen/400.css";
import Geometry from "./Geometry";
import "./style.css";
const homePath = import.meta.env.BASE_URL;
const philosophers = ["SOCRATES", "FRIEDRICH NIETZSCHE", "ARTHUR SCHOPENHAUER"];
const questions = [
  "Егер ҰБТ адамның білімін бағалау үшін жасалса, неге кейде бір ғана емтихан нәтижесі адамның болашағына соншалықты үлкен әсер етеді?",
  "Егер екі адамның қабілеті бірдей болса, бірақ біреуі ҰБТ-дан жоғары, екіншісі төмен балл жинаса, олардың мүмкіндіктерінің әртүрлі болуы әділетті ме?",
  "Егер адам жоғары балл жинап, бірақ алған білімін өмірде қолдана алмаса, оны білімді адам деп атауға бола ма?",
];
const rules = [
  "Сіз арнайы экспериментке қатысуға шақырылдыңыз.",
  "Сіздерге үш философиялық сұрақ ұсынылады.",
  "Әр сұрақты ой елегінен өткізуге 12 сағат уақыт беріледі.",
  "Жауап беруге асықпаңыз. Өз ойыңызды қалыптастырыңыз.",
  "Сайттан шығып, кейін қайта орала аласыз. Жауаптарыңыз автоматты түрде сақталады.",
  "Екі қатысушы да кезеңді аяқтағаннан кейін келесі кезең ашылады.",
  "Барлық кезең аяқталған соң эксперименттің негізгі мақсаты ашылады.",
  "Барлық кезеңді аяқтаған қатысушыларға арнайы марапат ұсынылады.",
];
function Button({ children, ...props }) {
  return (
    <button className="primary" {...props}>
      {children}
      <span aria-hidden="true" className="button-arrow" />
    </button>
  );
}
function App() {
  const [page, setPage] = useState(
    /\/admin\/?$/.test(location.pathname) ? "admin" : "welcome",
  );
  const [session, setSession] = useState(null),
    [ready, setReady] = useState(!configured);
  const previousPage = useRef(page);
  useEffect(() => {
    if (previousPage.current === page) return;
    previousPage.current = page;
    if (location.hash)
      history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [page]);
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <>
      <header>
        <a className="brand" href={homePath}>
          B<span className="brand-mark">/</span>A{" "}
          <small>BEYOND THE ANSWER</small>
        </a>
        <div className="header-tools">
          <span className="header-note">PROTOCOL 001</span>
          <details className="site-menu">
            <summary>
              МӘЗІР{" "}
              <span className="menu-icon" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
            </summary>
            <nav
              aria-label="Негізгі мәзір"
              onClick={(e) => {
                if (e.target.closest("a"))
                  e.currentTarget.parentElement.open = false;
              }}
            >
              <a href={homePath}>
                Басты бет <span>↗</span>
              </a>
              <a href={`${homePath}#protocol`}>
                Хаттама туралы <span>↗</span>
              </a>
              <a href={`${homePath}#idea`}>
                Эксперимент мәні <span>↗</span>
              </a>
            </nav>
          </details>
        </div>
      </header>
      <main>
        {!ready ? (
          <p className="loading">Жүктелуде…</p>
        ) : session ? (
          <Dashboard key={session.user.id} session={session} />
        ) : page === "welcome" ? (
          <Welcome next={() => setPage("rules")} />
        ) : page === "rules" ? (
          <section className="rules page">
            <span className="eyebrow">01 / ЭКСПЕРИМЕНТ ШАРТТАРЫ</span>
            <h1>
              Жауаптан бұрын
              <br />
              <em>ойлануға уақыт.</em>
            </h1>
            <div className="rule-list">
              {rules.map((r, i) => (
                <p key={r}>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  {r}
                </p>
              ))}
            </div>
            <Button onClick={() => setPage("login")}>ЖАЛҒАСТЫРУ</Button>
          </section>
        ) : (
          <Login admin={page === "admin"} back={() => setPage("welcome")} />
        )}
      </main>
      <footer>
        <div className="footer-links">
          <a href={`${homePath}#protocol`}>ХАТТАМА</a>
          <a href={`${homePath}#idea`}>ЖОБА ТУРАЛЫ</a>
        </div>
        <span>© {new Date().getFullYear()} BEYOND THE ANSWER</span>
        <span>PROTOCOL 002 — LOCKED</span>
      </footer>
    </>
  );
}
function Welcome({ next }) {
  return (
    <section className="welcome page">
      <div className="hero">
        <div className="hero-copy">
          <span className="eyebrow">ТӘУЕЛСІЗ ФИЛОСОФИЯЛЫҚ ЭКСПЕРИМЕНТ</span>
          <h1>
            BEYOND
            <br />
            THE
            <br />
            ANSWER<span className="pixel-period">.</span>
          </h1>
          <p className="tagline">
            Әр жауаптың ар жағында
            <br />
            жаңа сұрақ бар.
          </p>
          <Button onClick={next}>ЭКСПЕРИМЕНТТІ БАСТАУ</Button>
        </div>
        <div className="hero-art">
          <Geometry />
          <span className="art-caption">FIG. 001 — ОЙДЫҢ ПІШІНІ</span>
        </div>
      </div>
      <section
        className="protocol-feature"
        id="protocol"
        aria-labelledby="protocol-heading"
      >
        <span className="vertical-label">БІРІНШІ ХАТТАМА / 001</span>
        <div className="protocol-poster" aria-hidden="true">
          <div className="poster-grid" />
          <span className="poster-top">
            BEYOND THE ANSWER
            <br />
            EXPERIMENT SERIES
          </span>
          <div className="poster-sculpture">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
          <b>001</b>
          <span className="poster-bottom">
            СҰРАҚТАН БАСТАЛАДЫ.
            <br />
            ЖАУАППЕН АЯҚТАЛМАЙДЫ.
          </span>
        </div>
        <div className="protocol-details">
          <span className="eyebrow">ҚАЗІРГІ ЭКСПЕРИМЕНТ</span>
          <h2 id="protocol-heading">PROTOCOL 001</h2>
          <span className="heading-rule" />
          <ul className="spec-list">
            <li>
              <span aria-hidden="true">◇</span>
              <p>
                <span>Қатысушылар</span> Екі адам. Екі көзқарас.
              </p>
            </li>
            <li>
              <span aria-hidden="true">⌘</span>
              <p>
                <span>Кезеңдер</span> Socrates, Nietzsche, Schopenhauer
              </p>
            </li>
            <li>
              <span aria-hidden="true">◷</span>
              <p>
                <span>Уақыт</span> Әр сұраққа 12 сағат
              </p>
            </li>
            <li>
              <span aria-hidden="true">◎</span>
              <p>
                <span>Мақсат</span> Өз көзқарасыңызды қалыптастырып, сұраққа
                жаңа қырынан қарау. Ойлануға уақыт беріңіз.
              </p>
            </li>
          </ul>
          <div className="feature-actions">
            <Button onClick={next}>ҚАТЫСУ</Button>
            <a href="#idea" className="underlined">
              ТОЛЫҒЫРАҚ БІЛУ
            </a>
          </div>
        </div>
        <span className="feature-outline" aria-hidden="true">
          ?
        </span>
      </section>
      <section
        className="about-experiment"
        id="idea"
        aria-labelledby="idea-heading"
      >
        <div className="thought-pattern" aria-hidden="true">
          <svg viewBox="0 0 340 170">
            <defs>
              <path
                id="thought-shape"
                d="M25 24h0a24 24 0 1 1 24 24h24a24 24 0 0 0 24-24 24 24 0 1 1 24 24 24 24 0 0 0 0 48h24a24 24 0 0 0 24-24 24 24 0 1 1 24 24h24a24 24 0 0 0 24-24 24 24 0 1 1 24 24 24 24 0 0 0 0 48 24 24 0 1 1-24-24h-24a24 24 0 0 0-24 24 24 24 0 1 1-24-24h-24a24 24 0 0 0-24 24 24 24 0 1 1-24-24H73a24 24 0 0 0-24 24 24 24 0 1 1-24-24 24 24 0 0 0 0-48Z"
              />
            </defs>
            <g fill="none" stroke="currentColor" strokeWidth=".7">
              <use href="#thought-shape" transform="translate(0 21)" />
              <use href="#thought-shape" transform="translate(0 14)" />
              <use href="#thought-shape" transform="translate(0 7)" />
            </g>
            <use href="#thought-shape" fill="currentColor" />
          </svg>
        </div>
        <div>
          <h2 id="idea-heading">НЕ ҮШІН ЖӘНЕ ҚАЛАЙ?</h2>
          <span className="heading-rule" />
          <p>
            Бір сұрақ. Екі түрлі ой. Біз білім, таңдау және болашақ туралы бірге
            ойлануға арналған кеңістік жасадық.
          </p>
          <button className="underlined" onClick={next}>
            Эксперимент ережелерін оқу
          </button>
        </div>
      </section>
      <div className="facts">
        <div>
          <b>02</b>
          <span>қатысушы</span>
        </div>
        <div>
          <b>03</b>
          <span>философиялық кезең</span>
        </div>
        <div>
          <b>
            12<span>h</span>
          </b>
          <span>әр сұраққа уақыт</span>
        </div>
        <div>
          <b>∞</b>
          <span>ойлануға себеп</span>
        </div>
      </div>
    </section>
  );
}
function Login({ admin, back }) {
  const [id, setId] = useState("1"),
    [code, setCode] = useState(""),
    [email, setEmail] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: admin ? email : `participant00${id}@protocol.invalid`,
        password: code,
      });
      if (error)
        setError(
          "Кіру деректері сәйкес келмейді немесе байланыс үзілді. Қайта көріңіз.",
        );
    } catch {
      setError("Байланыс орнатылмады. Қайта көріңіз.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="login page">
      <button className="text-button" onClick={back}>
        ← БАСТЫ БЕТ
      </button>
      <span className="eyebrow">
        {admin ? "ADMIN / БАСҚАРУ" : "02 / ҚАТЫСУШЫНЫ АНЫҚТАУ"}
      </span>
      <h1>
        {admin ? "Басқару панелі" : "Сіздің ойыңыз."}
        <br />
        <em>{admin ? "Қорғалған кіру." : "Сіздің кеңістігіңіз."}</em>
      </h1>
      <p className="muted">Жалғастыру үшін жеке кодыңызды енгізіңіз.</p>
      {!configured ? (
        <div className="notice" role="status">
          Жүйе әлі қосылмаған. Эксперимент ұйымдастырушысы сервер байланысын
          баптауы керек.
        </div>
      ) : (
        <form onSubmit={login}>
          {admin ? (
            <label>
              Электрондық пошта
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
              />
            </label>
          ) : (
            <fieldset>
              <legend>ҚАТЫСУШЫ</legend>
              {["1", "2"].map((n) => (
                <label className={`choice ${id === n ? "chosen" : ""}`} key={n}>
                  <input
                    type="radio"
                    name="participant"
                    value={n}
                    checked={id === n}
                    onChange={() => setId(n)}
                  />
                  PARTICIPANT 00{n}
                </label>
              ))}
            </fieldset>
          )}
          <label>
            ЖЕКЕ КОД
            <input
              type="password"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••••••••••"
            />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <Button disabled={busy}>{busy ? "КІРУДЕ…" : "ЖҮЙЕГЕ КІРУ"}</Button>
        </form>
      )}
      <p className="micro">ЖЕКЕ ЖАУАПТАРЫҢЫЗ ТЕК ӨЗІҢІЗГЕ КӨРІНЕДІ.</p>
    </section>
  );
}
function Dashboard({ session }) {
  const [state, setState] = useState(null),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [writeBlocked, setWriteBlocked] = useState(false),
    [saving, setSaving] = useState(""),
    [story, setStory] = useState(false),
    [busy, setBusy] = useState(false),
    [submitting, setSubmitting] = useState(false),
    [now, setNow] = useState(Date.now()),
    [connected, setConnected] = useState(false),
    [conflict, setConflict] = useState(null);
  const local = useRef({
      text: "",
      dirty: false,
      revision: 0,
      key: null,
      busy: false,
      blocked: null,
    }),
    clock = useRef({ at: performance.now(), server: Date.now() }),
    refreshSeq = useRef(0),
    alive = useRef(true),
    current = useRef(null);
  async function refresh() {
    const seq = ++refreshSeq.current;
    const started = performance.now();
    const { data, error } = await supabase.rpc("protocol_state");
    if (!alive.current || seq !== refreshSeq.current) return;
    if (error) {
      setError(message(error));
      return;
    }
    clock.current = {
      at: performance.now(),
      server: Date.parse(data.server_time) + (performance.now() - started) / 2,
    };
    setNow(clock.current.server);
    current.current = data;
    setState(data);
    const stage = data.experiment.current_stage;
    const answer = data.answers.find((a) => a.stage === stage);
    const key = `${data.experiment.generation}/${stage}`;
    const deadline = data.stages.find((s) => s.number === stage)?.deadline;
    if (
      local.current.blocked === "EXPIRED" &&
      Date.parse(deadline) > Date.parse(data.server_time)
    ) {
      local.current.blocked = null;
      setWriteBlocked(false);
      setError("");
    }

    if (local.current.key !== key) {
      local.current.blocked = null;
      setWriteBlocked(false);
      setNotice("");
    }
    if (
      local.current.key !== key ||
      (!local.current.dirty && !local.current.busy)
    ) {
      local.current = {
        ...local.current,
        key,
        text: answer?.body || "",
        revision: answer?.revision || 0,
        dirty: false,
      };
      setText(local.current.text);
      setSaving(answer ? "Сақталды" : "");
      setConflict(null);
    }
  }
  useEffect(() => {
    alive.current = true;
    refresh();
    const channel = supabase
      .channel(`protocol-${session.user.id}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "experiment" },
        refresh,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "progress" },
        refresh,
      )
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
        if (status === "SUBSCRIBED") refresh();
      });
    const poll = setInterval(refresh, 10000);
    const tick = setInterval(
      () => setNow(clock.current.server + performance.now() - clock.current.at),
      1000,
    );
    const resume = () => {
      refresh();
    };
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    const leave = (e) => {
      if (local.current.dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      alive.current = false;
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("beforeunload", leave);
    };
  }, []);
  async function write(submit = false) {
    const s = current.current;
    if (!s || local.current.busy || local.current.blocked || conflict) return;
    const draft = local.current;
    const sent = draft.text;
    const key = draft.key;
    draft.busy = true;
    setBusy(true);
    setSubmitting(submit);
    setSaving("Сақталуда...");
    setError("");
    setNotice("");
    try {
      const { data, error } = await supabase.rpc("write_answer", {
        p_stage: s.experiment.current_stage,
        p_body: sent,
        p_revision: draft.revision,
        p_generation: s.experiment.generation,
        p_submit: submit,
      });
      if (error) {
        if (error.message.includes("CONFLICT")) {
          const { data: latest } = await supabase.rpc("protocol_state");
          const remote = latest?.answers.find(
            (a) => a.stage === s.experiment.current_stage,
          );
          if (remote) setConflict(remote);
        }
        throw error;
      }
      if (local.current.key === key) {
        local.current.revision = data.answer.revision;
        if (data.outcome === "accepted") {
          // An idempotent retry can return a different answer accepted in another tab.
          // Only the immutable server body can be described as saved at this point.
          if (local.current.text !== data.answer.body) {
            setNotice(
              "Жауап басқа терезеде қабылданған. Қабылданған нұсқа көрсетілді.",
            );
          }
          local.current.text = data.answer.body;
          local.current.dirty = false;
          setText(data.answer.body);
        } else {
          local.current.dirty = local.current.text !== sent;
        }
        setSaving(local.current.dirty ? "Сақталуда..." : "Сақталды");
        if (data.outcome === "story") setStory(true);
      }
      await refresh();
    } catch (e) {
      const terminal = [
        "EXPIRED",
        "LOCKED",
        "RESET",
        "NOT_AUTHORIZED",
        "INVALID_ANSWER",
        "EMPTY_ANSWER",
      ].find((code) => e?.message?.includes(code));
      if (terminal && local.current.key === key) {
        local.current.blocked = terminal;
        setWriteBlocked(true);
      }
      setError(message(e));
      setSaving("Сақтау орындалмады");
    } finally {
      local.current.busy = false;
      setBusy(false);
      setSubmitting(false);
    }
  }
  useEffect(() => {
    if (
      !local.current.dirty ||
      busy ||
      conflict ||
      writeBlocked ||
      local.current.blocked
    )
      return;
    const t = setTimeout(
      () => write(false),
      saving === "Сақтау орындалмады" ? 5000 : 800,
    );
    return () => clearTimeout(t);
  }, [text, busy, saving, conflict, writeBlocked]);
  async function logout() {
    if (local.current.busy) return;
    if (local.current.dirty && !local.current.blocked) await write(false);
    if (
      local.current.dirty &&
      !window.confirm(
        "Сақталмаған өзгерістер бар. Шықсаңыз, олар жоғалады. Серверде сақталған жауап қалады. Өзгерістерді сақтамай шығасыз ба?",
      )
    )
      return;
    const { error } = await supabase.auth.signOut();
    if (error) setError(message(error));
    else local.current.dirty = false;
  }
  if (!state)
    return (
      <section className="page">
        <p>Деректер жүктелуде…</p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button onClick={refresh}>ҚАЙТА КӨРУ</button>
        <button onClick={logout}>ШЫҒУ</button>
      </section>
    );
  const { experiment, participant, progress, answers, stages } = state;
  const stage = experiment.current_stage;
  const answer = answers.find((a) => a.stage === stage);
  const deadline = stages.find((s) => s.number === stage)?.deadline;
  const seconds =
    Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000)) || 0;
  const expired = Boolean(deadline) && seconds === 0;
  const completed = Boolean(answer?.accepted_at);
  const done = progress.filter((p) => p.participant === participant).length;
  const peerDone = progress.some(
    (p) => p.participant !== participant && p.stage === stage,
  );
  return (
    <section className="dashboard page">
      <div className="dashboard-top">
        <span className="eyebrow">
          {state.admin ? "ADMIN" : `PARTICIPANT 00${participant}`}{" "}
          <span className={connected ? "live" : "dim"}>
            ● {connected ? "LIVE" : "SYNC"}
          </span>
        </span>
        <button className="text-button" onClick={logout} disabled={busy}>
          ШЫҒУ ↗
        </button>
      </div>
      {state.admin ? (
        <Admin refresh={refresh} state={state} />
      ) : experiment.final_open ? (
        <Final />
      ) : (
        <>
          <div className="dashboard-heading">
            <div>
              <span className="eyebrow">PROTOCOL 001 / ОЙ КЕҢІСТІГІ</span>
              <h1>
                Жауап сізден
                <br />
                <em>басталады.</em>
              </h1>
            </div>
            <div className="timer">
              <span>ҚАЛҒАН УАҚЫТ</span>
              <strong>
                {[
                  Math.floor(seconds / 3600),
                  Math.floor(seconds / 60) % 60,
                  seconds % 60,
                ]
                  .map((n) => String(n).padStart(2, "0"))
                  .join(":")}
              </strong>
              <small>
                {expired ? "LOCKED" : completed ? "WAITING" : "ACTIVE"}
              </small>
            </div>
          </div>
          <ol className="steps">
            {philosophers.map((p, i) => (
              <li
                key={p}
                className={
                  i + 1 === stage ? "current" : i + 1 < stage ? "complete" : ""
                }
              >
                <span>
                  0{i + 1} /{" "}
                  {i + 1 < stage
                    ? "COMPLETED"
                    : i + 1 === stage
                      ? "ACTIVE"
                      : "LOCKED"}
                </span>
                <b>{p}</b>
              </li>
            ))}
          </ol>
          <div className="workspace">
            <article className="question">
              <span className="eyebrow">
                {["", "I", "II", "III"][stage]} КЕЗЕҢ /{" "}
                {philosophers[stage - 1] || "WAITING"}
              </span>
              <h2>
                {questions[stage - 1] ||
                  "Екінші қатысушының тіркелуі күтілуде..."}
              </h2>
              <div className="thin-line" />
              <p>
                Жауап беруге асықпаңыз.
                <br />
                Өз ойыңызды қалыптастырыңыз.
              </p>
              <span className="watermark">
                {String(stage).padStart(2, "0")}
              </span>
            </article>
            <div className="editor">
              <label htmlFor="answer">
                СІЗДІҢ ЖАУАБЫҢЫЗ{" "}
                <span>
                  {completed ? "COMPLETED" : expired ? "LOCKED" : "ЖЕКЕ"}
                </span>
              </label>
              <textarea
                id="answer"
                value={text}
                maxLength={20000}
                disabled={completed || expired || stage === 0 || submitting}
                onChange={(e) => {
                  local.current.text = e.target.value;
                  local.current.dirty = true;
                  if (
                    ["INVALID_ANSWER", "EMPTY_ANSWER"].includes(
                      local.current.blocked,
                    )
                  ) {
                    local.current.blocked = null;
                    setWriteBlocked(false);
                  }
                  setText(e.target.value);
                  setSaving("Сақталуда...");
                }}
                placeholder="Осы сұрақ туралы не ойлайсыз?"
              />
              <div className="save-row">
                <span aria-live="polite">
                  {saving || "Ойыңызды жаза бастаңыз"}
                </span>
                <span>{text.length} / 20 000</span>
              </div>
              {completed ? (
                <p className="notice">Екінші қатысушының жауабы күтілуде...</p>
              ) : expired ? (
                <p className="notice">
                  Уақыт аяқталды. Сақталған жауабыңыз сақталады. Ұйымдастырушыға
                  хабарласыңыз.
                </p>
              ) : (
                <Button
                  onClick={() => write(true)}
                  disabled={
                    busy ||
                    writeBlocked ||
                    !text.trim() ||
                    stage === 0 ||
                    Boolean(conflict)
                  }
                >
                  {busy ? "ЖІБЕРІЛУДЕ…" : "ЖАУАПТЫ ЖІБЕРУ"}
                </Button>
              )}
            </div>
          </div>
          <div className="bottom-status">
            <div>
              <i />
              {`PARTICIPANT 00${participant === 1 ? 2 : 1}`}
              <b>{peerDone ? "COMPLETED" : expired ? "LOCKED" : "ACTIVE"}</b>
            </div>
            <div>
              ЖАЛПЫ ПРОГРЕСС{" "}
              <progress value={done} max="3" aria-label="Жалпы прогресс" />
              <b>{done} / 3</b>
            </div>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {conflict && (
        <div className="notice">
          <p>Сервердегі соңғы нұсқа</p>
          <blockquote>{conflict.body}</blockquote>
          <button
            onClick={() => {
              local.current.text = conflict.body;
              local.current.revision = conflict.revision;
              local.current.dirty = false;
              setText(conflict.body);
              setConflict(null);
              setError("");
              refresh();
            }}
          >
            САҚТАЛҒАН НҰСҚАНЫ АЛУ
          </button>
          {!conflict.accepted_at && (
            <button
              onClick={() => {
                local.current.revision = conflict.revision;
                setConflict(null);
                setSaving("Сақталуда...");
              }}
            >
              ӨЗ МӘТІНІМДІ САҚТАУ
            </button>
          )}
        </div>
      )}
      {story && (
        <div className="modal-backdrop">
          <section
            className="story"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="story-title"
            onKeyDown={(e) => {
              if (e.key === "Tab") e.preventDefault();
              if (e.key === "Escape") setStory(false);
            }}
          >
            <span className="eyebrow">PROTOCOL INTERRUPTION / 001</span>
            <div className="story-symbol">!</div>
            <span className="error-label">ҚАТЕ</span>
            <h2 id="story-title">ЖАУАП ҚАБЫЛДАНБАДЫ</h2>
            <p>Сіздің жауабыңыз жеткілікті деңгейде ойластырылмаған.</p>
            <p>Асықпаңыз. Тереңірек ойланыңыз.</p>
            <Button autoFocus onClick={() => setStory(false)}>
              ОЙЛАНУДЫ ЖАЛҒАСТЫРУ
            </Button>
          </section>
        </div>
      )}
    </section>
  );
}
function Admin({ state, refresh }) {
  const [seconds, setSeconds] = useState("43200");
  const [hours, setHours] = useState(
    String(Math.floor(state.experiment.duration_seconds / 3600)),
  );
  const [minutes, setMinutes] = useState(
    String(Math.floor((state.experiment.duration_seconds % 3600) / 60)),
  );
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function action(action, duration = Number(seconds)) {
    if (
      action !== "timer" &&
      !confirm(
        action === "reset"
          ? "Барлық жауаптар мен прогресс өшіріледі. Жалғастырасыз ба?"
          : "Финалды тест үшін ашасыз ба?",
      )
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { error } = await supabase.rpc("admin_control", {
        p_action: action,
        p_seconds: duration,
      });
      if (error) throw error;
      await refresh();
      if (action === "timer")
        setNotice("Таймер өзгертілді. Жауаптар сақталды.");
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }
  function setTimer(event) {
    event.preventDefault();
    const total = Number(hours) * 3600 + Number(minutes) * 60;
    if (!Number.isInteger(total) || total < 60 || total > 604800) {
      setError("1 минуттан 168 сағатқа дейінгі уақытты таңдаңыз.");
      return;
    }
    action("timer", total);
  }
  return (
    <div className="admin">
      <h1>Экспериментті басқару</h1>
      <p>
        Кезең {state.experiment.current_stage} · {state.progress.length} / 6
      </p>
      <form className="timer-settings" onSubmit={setTimer}>
        <h2>Қалған уақытты өзгерту</h2>
        <p>
          Жаңа уақыт осы сәттен бастап есептеледі. Екі қатысушыға да ортақ.
          Жауаптар сақталады. Келесі кезеңдерге де осы ұзақтық беріледі.
        </p>
        <div className="timer-fields">
          <label>
            Сағат
            <input
              type="number"
              min="0"
              max="168"
              step="1"
              required
              value={hours}
              onChange={(e) => setHours(e.target.value)}
            />
          </label>
          <label>
            Минут
            <input
              type="number"
              min="0"
              max="59"
              step="1"
              required
              value={minutes}
              onChange={(e) => setMinutes(e.target.value)}
            />
          </label>
        </div>
        <Button disabled={busy || state.experiment.final_open}>
          ТАЙМЕРДІ ӨЗГЕРТУ
        </Button>
        {state.experiment.final_open && (
          <p>
            Эксперимент аяқталды. Жаңа эксперимент үшін прогресті қайта
            бастаңыз.
          </p>
        )}
      </form>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <hr className="admin-divider" />
      <label>
        Қайта басталғаннан кейінгі таймер
        <select value={seconds} onChange={(e) => setSeconds(e.target.value)}>
          <option value="43200">12 сағат</option>
          <option value="60">1 минут — тест</option>
        </select>
      </label>
      <Button disabled={busy} onClick={() => action("reset")}>
        ПРОГРЕСТІ ҚАЙТА БАСТАУ
      </Button>
      <button disabled={busy} onClick={() => action("final")}>
        ФИНАЛДЫ ТЕСТ ҮШІН АШУ
      </button>
    </div>
  );
}
function Final() {
  const [step, setStep] = useState(0);
  return (
    <div className="final">
      <span className="eyebrow">PROTOCOL 001 / COMPLETED</span>
      {step === 0 ? (
        <>
          <h1>СІЗДЕР ҮШ КЕЗЕҢДІ ДЕ АЯҚТАДЫҢЫЗДАР.</h1>
          <Button onClick={() => setStep(1)}>НӘТИЖЕНІ КӨРУ</Button>
        </>
      ) : step === 1 ? (
        <>
          <h1>
            ҰБТ-ДА НЕГІЗГІ
            <br />
            <em>МӘН НЕДЕ?</em>
          </h1>
          <p>
            ҰБТ — адамның білім деңгейін бағалауға және жоғары оқу орнына түсу
            мүмкіндігін анықтауға арналған ұлттық тестілеу жүйесі.
          </p>
          <p>
            Алайда адамның білімі, қабілеті мен болашақтағы мүмкіндіктері бір
            ғана санмен толық өлшенбеуі мүмкін.
          </p>
          <p>
            Бұл эксперименттің мақсаты — ҰБТ-ға дайын жауап беру емес, оның мәні
            туралы өз бетіңізше ойлануға мүмкіндік жасау.
          </p>
          <p>СІЗДЕР БІРІНШІ ХАТТАМАНЫ АЯҚТАДЫҢЫЗДАР.</p>
          <Button onClick={() => setStep(2)}>ЖАЛҒАСТЫРУ</Button>
        </>
      ) : (
        <>
          <h1>
            BEYOND
            <br />
            THE ANSWER
          </h1>
          <p className="ending">TO BE CONTINUED...</p>
          <span className="eyebrow">PROTOCOL 002: LOCKED</span>
        </>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
