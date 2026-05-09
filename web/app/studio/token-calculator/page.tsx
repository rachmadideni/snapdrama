"use client";

import { useState } from "react";
import { Calculator, Cpu, ArrowDown, ArrowUp, Phone, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const MODEL_NAME = "Dola-Seed-2.0-pro";

const DAILY_DATA = [
  { date: "May 1", tokens: 0, calls: 0 },
  { date: "May 2", tokens: 0, calls: 0 },
  { date: "May 3", tokens: 0, calls: 0 },
  { date: "May 4", tokens: 0, calls: 0 },
  { date: "May 5", tokens: 0, calls: 0 },
  { date: "May 6", tokens: 1847, calls: 2 },
  { date: "May 7", tokens: 494612, calls: 230 },
  { date: "May 8", tokens: 1846, calls: 2 },
];

const TOTAL_TOKENS = 498305;
const INPUT_TOKENS = 275047;
const OUTPUT_TOKENS = 223258;
const TOTAL_CALLS = 234;

const MAX_TOKENS = Math.max(...DAILY_DATA.map((d) => d.tokens));

function formatTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toString();
}

function formatCurrency(n: number, currency: string) {
  if (currency === "USD") return `$${n.toFixed(4)}`;
  return `¥${n.toFixed(4)}`;
}

export default function TokenCalculatorPage() {
  const [episodes, setEpisodes] = useState(60);
  const [inputPerEp, setInputPerEp] = useState(
    Math.round(INPUT_TOKENS / TOTAL_CALLS)
  );
  const [outputPerEp, setOutputPerEp] = useState(
    Math.round(OUTPUT_TOKENS / TOTAL_CALLS)
  );
  const [inputPrice, setInputPrice] = useState(0.14);
  const [outputPrice, setOutputPrice] = useState(0.28);
  const [cacheRatio, setCacheRatio] = useState(0.4);
  const [currency, setCurrency] = useState<"USD" | "CNY">("USD");

  const callsPerEpisode = Math.ceil(TOTAL_CALLS / Math.max(1, TOTAL_CALLS / 60));
  const projectedInputTokens = episodes * inputPerEp;
  const projectedOutputTokens = episodes * outputPerEp;
  const projectedCachedInput = projectedInputTokens * cacheRatio;
  const projectedFreshInput = projectedInputTokens * (1 - cacheRatio);
  const cachePrice = inputPrice * 0.1;

  const inputCost = (projectedFreshInput / 1_000_000) * inputPrice;
  const cacheCost = (projectedCachedInput / 1_000_000) * cachePrice;
  const outputCost = (projectedOutputTokens / 1_000_000) * outputPrice;
  const totalCost = inputCost + cacheCost + outputCost;

  const cnyCost = totalCost * 7.25;
  const displayCost = currency === "USD" ? totalCost : cnyCost;
  const displaySymbol = currency === "USD" ? "$" : "¥";

  return (
    <div className="p-6 space-y-6">
      {/* Page header */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-9 rounded-lg bg-primary/10 flex items-center justify-center">
          <Calculator className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h1 className="text-xl font-semibold">Token Usage Calculator</h1>
          <p className="text-sm text-muted-foreground">
            BytePlus Ark · {MODEL_NAME}
          </p>
        </div>
        <div className="ml-auto flex gap-1">
          <Button
            variant={currency === "USD" ? "default" : "outline"}
            size="sm"
            onClick={() => setCurrency("USD")}
          >
            USD
          </Button>
          <Button
            variant={currency === "CNY" ? "default" : "outline"}
            size="sm"
            onClick={() => setCurrency("CNY")}
          >
            CNY
          </Button>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-4 gap-4">
        <StatCard
          label="Total tokens"
          value={TOTAL_TOKENS.toLocaleString()}
          icon={<TrendingUp className="h-4 w-4" />}
          highlight
        />
        <StatCard
          label="Input tokens"
          value={INPUT_TOKENS.toLocaleString()}
          icon={<ArrowDown className="h-4 w-4 text-blue-500" />}
          badge="Cache"
        />
        <StatCard
          label="Output tokens"
          value={OUTPUT_TOKENS.toLocaleString()}
          icon={<ArrowUp className="h-4 w-4 text-violet-500" />}
        />
        <StatCard
          label="Total calls"
          value={TOTAL_CALLS.toLocaleString()}
          icon={<Phone className="h-4 w-4 text-emerald-500" />}
        />
      </div>

      {/* Chart */}
      <div className="rounded-xl border bg-card p-5">
        <div className="flex items-center gap-2 mb-5">
          <Cpu className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Daily Token Usage</span>
          <span className="ml-auto text-xs text-muted-foreground">May 1 – May 8, 2026</span>
        </div>

        <div className="flex items-end gap-2 h-48">
          {DAILY_DATA.map((d) => {
            const heightPct =
              MAX_TOKENS > 0 ? (d.tokens / MAX_TOKENS) * 100 : 0;
            return (
              <div
                key={d.date}
                className="flex-1 flex flex-col items-center gap-1 h-full group"
              >
                <div className="flex-1 w-full flex items-end">
                  <div
                    className={cn(
                      "w-full rounded-t-sm transition-all",
                      d.tokens > 0
                        ? "bg-[#9CA3FF] group-hover:bg-[#818CF8]"
                        : "bg-transparent"
                    )}
                    style={{ height: `${Math.max(heightPct, d.tokens > 0 ? 2 : 0)}%` }}
                    title={`${d.date}: ${d.tokens.toLocaleString()} tokens`}
                  />
                </div>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                  {d.date}
                </span>
              </div>
            );
          })}
        </div>

        {/* Y-axis labels */}
        <div className="mt-3 flex justify-between text-[10px] text-muted-foreground border-t pt-2">
          <span>0</span>
          <span>{formatTokens(MAX_TOKENS / 4)} Tokens</span>
          <span>{formatTokens(MAX_TOKENS / 2)} Tokens</span>
          <span>{formatTokens((MAX_TOKENS * 3) / 4)} Tokens</span>
          <span>{formatTokens(MAX_TOKENS)} Tokens</span>
        </div>
      </div>

      {/* Calculator */}
      <div className="rounded-xl border bg-card p-5 space-y-5">
        <h2 className="text-sm font-semibold">Cost Estimator</h2>

        <div className="grid grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="space-y-4">
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Pipeline Parameters
            </h3>
            <Field label="Episodes to produce" hint="# episodes">
              <Input
                type="number"
                min={1}
                value={episodes}
                onChange={(e) => setEpisodes(Number(e.target.value))}
              />
            </Field>
            <Field label="Avg input tokens / call" hint="based on real usage">
              <Input
                type="number"
                min={1}
                value={inputPerEp}
                onChange={(e) => setInputPerEp(Number(e.target.value))}
              />
            </Field>
            <Field label="Avg output tokens / call" hint="based on real usage">
              <Input
                type="number"
                min={1}
                value={outputPerEp}
                onChange={(e) => setOutputPerEp(Number(e.target.value))}
              />
            </Field>
            <Field label="Cache hit ratio" hint="0.0 – 1.0">
              <Input
                type="number"
                min={0}
                max={1}
                step={0.05}
                value={cacheRatio}
                onChange={(e) => setCacheRatio(Number(e.target.value))}
              />
            </Field>
          </div>

          {/* Pricing */}
          <div className="space-y-4">
            <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Pricing (USD per 1M tokens)
            </h3>
            <Field label="Input price / 1M tokens">
              <Input
                type="number"
                min={0}
                step={0.01}
                value={inputPrice}
                onChange={(e) => setInputPrice(Number(e.target.value))}
              />
            </Field>
            <Field label="Output price / 1M tokens">
              <Input
                type="number"
                min={0}
                step={0.01}
                value={outputPrice}
                onChange={(e) => setOutputPrice(Number(e.target.value))}
              />
            </Field>
            <Field
              label="Cache read price / 1M tokens"
              hint={`auto: ${(inputPrice * 0.1).toFixed(3)} (10% of input)`}
            >
              <Input
                type="number"
                value={(inputPrice * 0.1).toFixed(3)}
                readOnly
                className="bg-muted/40 text-muted-foreground"
              />
            </Field>
          </div>
        </div>

        {/* Result */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Projection for {episodes} episodes
          </h3>
          <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <CostRow
              label="Input tokens (fresh)"
              tokens={projectedFreshInput}
              cost={inputCost}
              symbol={displaySymbol}
              multiplier={currency === "CNY" ? 7.25 : 1}
            />
            <CostRow
              label="Input tokens (cache)"
              tokens={projectedCachedInput}
              cost={cacheCost}
              symbol={displaySymbol}
              multiplier={currency === "CNY" ? 7.25 : 1}
            />
            <CostRow
              label="Output tokens"
              tokens={projectedOutputTokens}
              cost={outputCost}
              symbol={displaySymbol}
              multiplier={currency === "CNY" ? 7.25 : 1}
            />
          </div>
          <div className="border-t pt-3 flex items-end justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Estimated total</p>
              <p className="text-2xl font-bold tabular-nums">
                {displaySymbol}
                {displayCost.toFixed(4)}
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground space-y-0.5">
              <p>
                {formatTokens(projectedInputTokens + projectedOutputTokens)} total tokens
              </p>
              <p>
                {displaySymbol}
                {(displayCost / episodes).toFixed(5)} per episode
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  badge,
  highlight,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  badge?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border p-4",
        highlight ? "border-l-4 border-l-foreground" : ""
      )}
    >
      <div className="flex items-center gap-1.5 mb-1">
        {icon}
        <span className="text-xs text-muted-foreground">{label}</span>
        {badge && (
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-1">
            {badge}
          </Badge>
        )}
      </div>
      <p
        className={cn(
          "text-2xl font-bold tabular-nums",
          highlight ? "" : "text-muted-foreground"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">
        {label}
        {hint && (
          <span className="text-muted-foreground ml-1.5 font-normal">
            ({hint})
          </span>
        )}
      </Label>
      {children}
    </div>
  );
}

function CostRow({
  label,
  tokens,
  cost,
  symbol,
  multiplier,
}: {
  label: string;
  tokens: number;
  cost: number;
  symbol: string;
  multiplier: number;
}) {
  return (
    <>
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right tabular-nums">
        {formatTokens(tokens)} →{" "}
        <span className="font-medium">
          {symbol}
          {(cost * multiplier).toFixed(4)}
        </span>
      </span>
    </>
  );
}
