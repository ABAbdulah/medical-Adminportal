import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Alert, Badge, Button, Card, CardBody, CardHeader, EmptyState, Field, Input, Spinner } from "../../components/ui";
import { api } from "../../lib/api";
import type { AdminAIUsagePage } from "../../lib/admin-types";

const PAGE_SIZE = 25;

/** What each `ai_usage.feature` value means. tags and verify are old rows from features that were removed. */
const FEATURE_LABELS: Record<string, string> = {
  tutor: "Tutor",
  topic: "Topic pages",
  tags: "Note tags (removed)",
  verify: "Note check (removed)",
};

function usd(value: number): string {
  return `$${value.toFixed(2)}`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
}

/** The current calendar month in UTC, as YYYY-MM: the cap resets on the 1st, UTC. */
function currentMonth(): string {
  return new Date().toISOString().slice(0, 7);
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardBody>
        <p className="text-xs font-medium text-muted">{label}</p>
        <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </CardBody>
    </Card>
  );
}

export function AdminAIUsage() {
  const [month, setMonth] = useState(currentMonth);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [onlyCapped, setOnlyCapped] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const usage = useQuery({
    queryKey: ["admin", "ai-usage", month, query, onlyCapped, page],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), page_size: String(PAGE_SIZE) });
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) params.set("month", month);
      if (query) params.set("q", query);
      if (onlyCapped) params.set("only_capped", "true");
      return api.get<AdminAIUsagePage>(`/api/admin/ai-usage?${params.toString()}`);
    },
    placeholderData: (previous) => previous,
  });

  const data = usage.data;
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">AI usage</h1>
        <p className="text-sm text-muted">
          What each student's AI use cost this month, and who has reached the monthly cap. A student at the cap is
          refused until the 1st (UTC). The cap is set under Portal settings.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Students who used AI" value={data ? data.totals.users.toLocaleString() : "—"} />
        <Stat label="Total AI spend" value={data ? usd(data.totals.spent_usd) : "—"} />
        <Stat
          label="At the monthly cap"
          value={data ? data.totals.capped_users.toLocaleString() : "—"}
          hint={data ? `Cap: ${usd(data.limit_usd)} per paid student` : undefined}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <Field label="Month" htmlFor="ai-usage-month">
          <Input id="ai-usage-month" type="month" className="sm:w-44" value={month} max={currentMonth()}
            onChange={(event) => { setMonth(event.target.value); setPage(1); }} />
        </Field>
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input className="pl-9" placeholder="Search by name or email…" value={search} maxLength={120}
            onChange={(event) => setSearch(event.target.value)} aria-label="Search students" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyCapped}
            onChange={(event) => { setOnlyCapped(event.target.checked); setPage(1); }} />
          Only students at the cap
        </label>
      </div>

      {usage.isLoading ? (
        <Spinner />
      ) : usage.error ? (
        <Alert>{(usage.error as Error).message}</Alert>
      ) : !data?.items.length ? (
        <EmptyState
          title={onlyCapped ? "Nobody has reached the cap" : query ? "No matching students" : "No AI use in this month"}
          description={onlyCapped ? "No student has spent the monthly cap in this month." : "Students appear here once they use the AI tutor or open a topic page."}
        />
      ) : (
        <Card className="overflow-hidden">
          <CardHeader title={`${data.month}`} description={`${data.total.toLocaleString()} student${data.total === 1 ? "" : "s"}, biggest spender first`} />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted">
                  <th className="px-4 py-3 font-medium">Student</th>
                  <th className="px-4 py-3 font-medium">Plan</th>
                  <th className="min-w-44 px-4 py-3 font-medium">Spent</th>
                  <th className="px-4 py-3 text-right font-medium">Requests</th>
                  <th className="px-4 py-3 font-medium">By feature</th>
                  <th className="px-4 py-3 font-medium">Last used</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((row) => (
                  <tr key={row.user_id} className="border-b border-border/60 align-top last:border-0">
                    <td className="max-w-64 px-4 py-3">
                      <p className="truncate font-medium">{row.full_name || "—"}</p>
                      <p className="truncate text-xs text-muted">{row.email}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{row.subscription_status}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium tabular-nums">{usd(row.spent_usd)}</p>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-surface-2" aria-hidden>
                        <div
                          className={clsx("h-full rounded-full", row.at_cap ? "bg-danger" : row.percent_of_cap >= 80 ? "bg-warning" : "bg-accent")}
                          style={{ width: `${Math.min(100, row.percent_of_cap)}%` }}
                        />
                      </div>
                      <p className="mt-0.5 text-xs text-muted tabular-nums">{Math.round(row.percent_of_cap)}% of cap</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.requests}</td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {Object.entries(row.by_feature).map(([feature, amount]) => (
                        <p key={feature}>{FEATURE_LABELS[feature] ?? feature}: {usd(amount)}</p>
                      ))}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(row.last_used_at)}</td>
                    <td className="px-4 py-3">
                      {row.at_cap ? <Badge tone="danger">At cap</Badge> : <Badge tone="neutral">Under cap</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-3 py-2">
            <span className="text-xs text-muted">Page {page} of {totalPages}</span>
            <div className="flex gap-1">
              <Button variant="ghost" size="icon" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} aria-label="Previous page">
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" disabled={page >= totalPages} onClick={() => setPage((value) => value + 1)} aria-label="Next page">
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
