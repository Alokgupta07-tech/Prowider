"use client";
import useSWR from "swr";
import { useState, useEffect, useRef } from "react";
import { read, date } from "@/lib/client";
import { Live, Status, type Provider } from "@/components/workspace";
import {
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowDownRight,
} from "lucide-react";
type Lead = {
  sequence: number;
  id: string;
  provider: number;
  service: number;
  name: string;
  mobile: string;
  city: string;
  trace: string[];
  description: string;
  allocated: string;
};
type Data = {
  providers: Provider[];
  enquiries: number;
  pending: number;
  matches: number;
  leads: Lead[];
};
export default function Dashboard() {
  const [page, setPage] = useState(1),
    [provider, select] = useState(0),
    [service, filter] = useState(0),
    [search, set] = useState(""),
    [q, query] = useState(""),
    [lead, open] = useState<Lead>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      query(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);
  const {
    data: d,
    error,
    mutate,
  } = useSWR<Data>(
    "dashboard?" +
      new URLSearchParams({
        page: String(page),
        provider: String(provider),
        service: String(service),
        search: q,
      }),
    read,
    { refreshInterval: 3000, keepPreviousData: true },
  );
  const total = d?.providers.reduce((a, p) => a + p.total, 0);
  return (
    <>
      <header>
        <h1>Provider dashboard</h1>
        <Live error={error} reload={mutate} />
      </header>
      {!d ? (
        <p role="status">
          {error ? "Cannot load provider data." : "Loading dashboard…"}
        </p>
      ) : (
        <>
          <section className="stats">
            {Object.entries({
              Enquiries: d.enquiries,
              Allocated: d.enquiries - d.pending,
              Pending: d.pending,
              Assignments: total,
              "Active providers": d.providers.filter((p) => p.active).length,
              "Available slots": d.providers.reduce(
                (a, p) => a + (p.active ? p.remaining : 0),
                0,
              ),
            }).map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </section>
          <div className="sectionTitle">
            <h2>Providers</h2>
            <small>10 leads per monthly allowance</small>
          </div>
          <section className="providers">
            {d.providers.map((p) => (
              <button
                key={p.id}
                aria-pressed={provider === p.id}
                className="provider"
                onClick={() => {
                  select(provider === p.id ? 0 : p.id);
                  setPage(1);
                  document
                    .getElementById("feed")
                    ?.scrollIntoView({ block: "nearest" });
                }}
              >
                <span className="line">
                  <strong>{p.name}</strong>
                  <Status p={p} />
                </span>
                <small>
                  {p.services.map((x) => "Service " + x).join(" · ")}
                </small>
                <span className="meter">
                  <i style={{ width: p.used * 10 + "%" }} />
                </span>
                <span className="line">
                  <span>{p.remaining} left</span>
                  <small>{p.used}/10 used</small>
                </span>
                <span className="line foot">
                  {p.monthly} this month · {p.total} all time <ArrowDownRight />
                </span>
              </button>
            ))}
          </section>
          <section className="panel feed" id="feed">
            <div className="line filters">
              <h2>
                {provider
                  ? "Provider " + provider + " leads"
                  : "Received leads"}
              </h2>
              <label className="search">
                <Search />
                <input
                  aria-label="Search leads"
                  value={search}
                  onChange={(e) => set(e.target.value)}
                  placeholder="Name or mobile"
                />
              </label>
              <select
                aria-label="Filter service"
                value={service}
                onChange={(e) => {
                  filter(+e.target.value);
                  setPage(1);
                }}
              >
                <option value={0}>All services</option>
                {[1, 2, 3].map((i) => (
                  <option value={i} key={i}>
                    Service {i}
                  </option>
                ))}
              </select>
              <button
                className="quiet"
                onClick={() => {
                  select(0);
                  filter(0);
                  set("");
                  setPage(1);
                }}
              >
                Clear
              </button>
            </div>
            {d.leads.length ? (
              <table>
                <thead>
                  <tr>
                    {[
                      "Customer",
                      "City",
                      "Service",
                      "Provider",
                      "Received",
                      "",
                    ].map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.leads.map((l) => (
                    <tr key={l.sequence}>
                      <td>
                        {l.name}
                        <small>{l.mobile}</small>
                      </td>
                      <td>{l.city}</td>
                      <td>Service {l.service}</td>
                      <td>Provider {l.provider}</td>
                      <td>{date(l.allocated)}</td>
                      <td>
                        <button
                          onClick={() => {
                            open(l);
                            dialog.current?.showModal();
                          }}
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">
                No leads to show. Try another filter or submit an enquiry.
              </p>
            )}
            <div className="line pager">
              <small>
                {d.matches} assignments · Page {page}
              </small>
              <button
                aria-label="Previous"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next"
                disabled={page * 8 >= d.matches}
                onClick={() => setPage(page + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </section>
          <dialog ref={dialog}>
            <div className="stack">
              <div className="line">
                <h2>{lead?.name}</h2>
                <button
                  aria-label="Close"
                  onClick={() => dialog.current?.close()}
                >
                  <X />
                </button>
              </div>
              <p>
                {lead?.mobile} · {lead?.city} · Service {lead?.service}
              </p>
              <small>{lead && date(lead.allocated)}</small>
              <p>{lead?.description}</p>
              <h3>Why these providers?</h3>
              {lead?.trace.map((x) => (
                <div key={x}>{x}</div>
              ))}
              <code>{lead?.id}</code>
            </div>
          </dialog>
        </>
      )}
    </>
  );
}
