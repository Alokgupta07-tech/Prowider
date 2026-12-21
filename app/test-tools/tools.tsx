"use client";
import { useState } from "react";
import useSWR from "swr";
import { api, date, read } from "@/lib/client";
import { Live, Status, type Provider } from "@/components/workspace";
type Data = {
  providers: Provider[];
  pending: { id: string; service: number; reason: string; trace: string[] }[];
  payments: { id: string; status: string; provider: number }[];
  events: {
    id: string;
    payment: string;
    outcome: string;
    applied: boolean;
    created: string;
  }[];
  notifications: { id: number; error: string; attempts: number }[];
  activity: { id: number; detail: string; created: string }[];
};
type Checks = Record<string, number>;
type Batch = {
  batch: string;
  start: number;
  end: number;
  average: number;
  checks: Checks;
  count: number;
  stored: number;
  allocated: number;
  pending: number;
  duplicates: number;
  errors: number;
  assignments: number;
  rows: { status: string; id?: string; ms: number }[];
};
function Report({ checks }: { checks: Checks }) {
  return (
    <div>
      <h3>
        {Object.values(checks).some(Boolean)
          ? "Integrity check failed"
          : "All integrity checks passed"}
      </h3>
      {Object.entries(checks).map(([k, v]) => (
        <div className="row" key={k}>
          {k}
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
}
const tabs = [
  "Generate leads",
  "Payments",
  "Providers",
  "Pending",
  "Notifications",
  "Integrity",
  "Activity",
];
export default function Tools() {
  const {
    data: d,
    error,
    mutate,
  } = useSWR<Data>("test/events", read, { refreshInterval: 3000 });
  const [tab, go] = useState(0),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [service, pick] = useState(1),
    [fail, toggle] = useState(false),
    [p, select] = useState(1),
    [id, choose] = useState(""),
    [batch, save] = useState<Batch>(),
    [checks, set] = useState<Checks>();
  async function run(action: () => Promise<string>) {
    wait(true);
    say("");
    try {
      say(await action());
      await mutate();
    } catch (e) {
      say("Error · " + (e as Error).message);
    } finally {
      wait(false);
    }
  }
  function generate(count: number, duplicate = false) {
    run(async () => {
      const b: Batch = await api("test/generate-leads", {
        service,
        fail,
        count,
        duplicate,
      });
      save(b);
      return b.errors
        ? b.errors + " requests failed"
        : b.stored +
            " stored · " +
            b.allocated +
            " allocated · " +
            b.pending +
            " pending · " +
            b.duplicates +
            " duplicates";
    });
  }
  const payments = d?.payments.filter((x) => x.provider === p) || [];
  const payment = id || payments[0]?.id;
  return (
    <>
      <header>
        <h1>Test tools</h1>
        <Live error={error} reload={mutate} />
      </header>
      <p>
        These operations change the shared demo database. Use synthetic data
        only.
      </p>
      <div className="tabs">
        {tabs.map((t, i) => (
          <button
            disabled={busy}
            key={t}
            aria-pressed={tab === i}
            onClick={() => {
              go(i);
              say("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div
        role="status"
        className={message.startsWith("Error") ? "bad" : "notice"}
      >
        {busy ? "Working…" : message}
      </div>
      {!d ? (
        <p>{error ? "Cannot load tools." : "Loading tools…"}</p>
      ) : (
        <fieldset className="panel stack" disabled={busy}>
          <h2>{tabs[tab]}</h2>
          {tab === 0 && (
            <>
              <label>
                Service type
                <select value={service} onChange={(e) => pick(+e.target.value)}>
                  {[1, 2, 3, 0].map((i) => (
                    <option key={i} value={i}>
                      {i ? "Service " + i : "Mixed services"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  checked={fail}
                  onChange={(e) => toggle(e.target.checked)}
                />
                Simulate notification failure for this batch
              </label>
              <div className="actions">
                {[1, 10, 20].map((n) => (
                  <button
                    key={n}
                    className={n === 1 ? "primary" : ""}
                    onClick={() => generate(n)}
                  >
                    Generate {n} {n === 1 ? "lead" : "simultaneously"}
                  </button>
                ))}
                <button onClick={() => generate(10, true)}>
                  Send 10 identical requests
                </button>
              </div>
              {batch && (
                <>
                  <h3>Last batch · {batch.batch.slice(0, 8)}</h3>
                  <small>
                    {date(batch.start)} → {date(batch.end)} ·{" "}
                    {batch.end - batch.start} ms total · {batch.average} ms
                    average
                  </small>
                  <div className="summary">
                    {(
                      [
                        "count",
                        "stored",
                        "allocated",
                        "pending",
                        "duplicates",
                        "errors",
                        "assignments",
                      ] as const
                    ).map((k) => (
                      <div key={k}>
                        {k} <strong>{batch[k]}</strong>
                      </div>
                    ))}
                  </div>
                  <details>
                    <summary>Individual results</summary>
                    {batch.rows.map((r, i) => (
                      <div key={i} className="row">
                        {i + 1} · {r.id?.slice(0, 8)} {r.status}
                        <span>{r.ms} ms</span>
                      </div>
                    ))}
                  </details>
                  <Report checks={batch.checks} />
                </>
              )}
            </>
          )}
          {tab === 1 && (
            <>
              <label>
                Provider
                <select
                  value={p}
                  onChange={(e) => {
                    select(+e.target.value);
                    choose("");
                  }}
                >
                  {d.providers.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name} · {x.remaining} left
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    const r = await api("subscribe", { provider: p });
                    choose(r.id);
                    return "Payment pending · " + r.id.slice(0, 8);
                  })
                }
              >
                Create pending payment
              </button>
              {payments.length > 0 && (
                <label>
                  Payment
                  <select
                    value={payment}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {payments.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.id.slice(0, 8)} · {x.status}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="actions">
                {["success", "failed", "duplicate", "invalid"].map(
                  (mode, i) => (
                    <button
                      key={mode}
                      disabled={!payment}
                      onClick={() =>
                        run(
                          async () =>
                            "Callback · " +
                            (await api("test/payment", { mode, payment }))
                              .result,
                        )
                      }
                    >
                      {
                        [
                          "Simulate success",
                          "Simulate failure",
                          "Replay webhook",
                          "Invalid signature",
                        ][i]
                      }
                    </button>
                  ),
                )}
              </div>
              <h3>Recent payment events · all providers</h3>
              {!d.events.length && <p>No processed events yet.</p>}
              {d.events.map((x) => (
                <div key={x.id} className="row">
                  {x.payment.slice(0, 8)} · {x.outcome} ·{" "}
                  {x.applied ? "applied" : "ignored"}
                  <small>{date(x.created)}</small>
                </div>
              ))}
            </>
          )}
          {tab === 2 &&
            d.providers.map((x) => (
              <div className="row" key={x.id}>
                <strong>{x.name}</strong>
                <Status p={x} />
                <span>
                  {x.remaining}/10 left ·{" "}
                  {x.subscribed_at ? "Subscribed" : "Unsubscribed"}
                </span>
                <button
                  onClick={() =>
                    run(async () => {
                      await api(
                        "test/providers",
                        { provider: x.id, active: !x.active },
                        "PATCH",
                      );
                      return x.name + (x.active ? " paused" : " activated");
                    })
                  }
                >
                  {x.active ? "Pause" : "Activate"}
                </button>
              </div>
            ))}
          {tab === 3 && (
            <>
              {!d.pending.length ? (
                <p>All enquiries assigned.</p>
              ) : (
                <button
                  onClick={() =>
                    run(async () => {
                      const r = await api("test/retry-allocation", {});
                      return (
                        r.allocated +
                        " allocated from " +
                        r.checked +
                        " checked"
                      );
                    })
                  }
                >
                  Retry queue (up to 50)
                </button>
              )}
              {d.pending.map((l) => (
                <div className="row" key={l.id}>
                  <details>
                    <summary>
                      {l.id.slice(0, 8)} · Service {l.service} · {l.reason}
                    </summary>
                    {l.trace.map((t) => (
                      <p key={t}>{t}</p>
                    ))}
                  </details>
                  <button
                    onClick={() =>
                      run(
                        async () =>
                          "Enquiry " +
                          (await api("test/retry-allocation", { id: l.id }))
                            .status,
                      )
                    }
                  >
                    Retry
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 4 && (
            <>
              <p>
                Simulated email delivery. Use Generate leads to force a failure.
              </p>
              {!d.notifications.length && <p>No unsent notifications.</p>}
              {d.notifications.map((n) => (
                <div className="row" key={n.id}>
                  #{n.id} · {n.error || "Pending"} · Attempts {n.attempts}
                  <button
                    onClick={() =>
                      run(async () =>
                        (await api("test/retry-notification", { id: n.id }))
                          .changed
                          ? "Notification sent"
                          : "Already sent",
                      )
                    }
                  >
                    Retry delivery
                  </button>
                </div>
              ))}
            </>
          )}
          {tab === 5 && (
            <>
              <button
                className="primary"
                onClick={() =>
                  run(async () => {
                    set(await api("test/integrity"));
                    return "Database checked";
                  })
                }
              >
                Run integrity check
              </button>
              {checks && <Report checks={checks} />}
            </>
          )}
          {tab === 6 && (
            <>
              {!d.activity.length && <p>No activity yet.</p>}
              {d.activity.map((a) => (
                <div className="row" key={a.id}>
                  {a.detail}
                  <small>{date(a.created)}</small>
                </div>
              ))}
            </>
          )}
        </fieldset>
      )}
    </>
  );
}
