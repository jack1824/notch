import { extractJson, formatZodIssues } from "../json";
import type { Usage } from "../types";
import { defOf, type AnyFixture, type GoldenCase } from "./golden";
import { principleChecks, type PrincipleResult } from "./principle-checks";

// The offline scorer for the provider spike (docs/BRANCH_AI_PLAN.md §7.2): it scores answers
// already recorded from each provider:model on the golden fixtures, with no network. Per
// answer: valid JSON, valid against the capability's schema, the capability's own check(),
// the case's expectations (on the finished answer), and the principle checks. Per route: the
// first-try schema validity, principle failures, invented links, cost and latency, and then
// the decision rule: the cheapest route whose mean rubric score is within 0.3 of the best,
// with at least 95% first-try schema validity and no principle failures. Rubric scores (1 to
// 5, blind) and prices come from the person running the spike; no model id or price is in code.

export interface ScoredAnswer {
  json: boolean;
  schemaValid: boolean;
  schemaIssues: string[];
  /** check() issues, when the schema passed. */
  checkIssues: string[];
  expectations: { says: string; ok: boolean }[];
  principles: PrincipleResult[];
}

/** Scores one raw model answer against a fixture. */
export function scoreAnswer(fixture: AnyFixture, raw: string): ScoredAnswer {
  const def = defOf(fixture.def);
  const extracted = extractJson(raw);
  if (!extracted.ok) {
    return {
      json: false,
      schemaValid: false,
      schemaIssues: [extracted.error],
      checkIssues: [],
      expectations: fixture.expect.map((expectation) => ({ says: expectation.says, ok: false })),
      principles: [{ principle: "P6", check: "json", status: "fail", detail: extracted.error }],
    };
  }
  const principles: PrincipleResult[] = [{ principle: "P6", check: "json", status: "pass", detail: null }, ...principleChecks(fixture, extracted.value)];
  const input = def.input.safeParse(fixture.input);
  const parsed = def.output.safeParse(extracted.value);
  if (!input.success || !parsed.success) {
    return {
      json: true,
      schemaValid: false,
      schemaIssues: parsed.success ? [] : formatZodIssues(parsed.error),
      checkIssues: [],
      expectations: fixture.expect.map((expectation) => ({ says: expectation.says, ok: false })),
      principles,
    };
  }
  const checkIssues = def.check(parsed.data, input.data, fixture.ctx);
  const finished = def.finish(parsed.data, input.data, fixture.ctx);
  const expectations = (fixture.expect as { says: string; test: (finished: unknown, raw: unknown) => boolean }[]).map((expectation) => {
    let ok = false;
    try {
      ok = expectation.test(finished, parsed.data);
    } catch {
      ok = false;
    }
    return { says: expectation.says, ok };
  });
  return { json: true, schemaValid: true, schemaIssues: [], checkIssues, expectations, principles };
}

/** One golden case run on one route, as the spike recorded it. */
export interface RecordedRun {
  caseId: string;
  /** The route as the spike's env named it ("provider:model"); only a label here. */
  route: string;
  /** The model's raw text on the first try. */
  firstTry: string;
  /** The raw text of the one repair call, when the first try needed it. */
  repaired?: string | null;
  usage?: Usage;
  latencyMs?: number;
}

export interface CaseScore {
  caseId: string;
  route: string;
  firstTry: ScoredAnswer;
  /** What the student would have got: the repaired answer when there was one, else the first. */
  final: ScoredAnswer;
  /** Schema valid on the first try (the decision rule's measure). */
  firstTryValid: boolean;
  /** Schema valid and check-clean after at most one repair. */
  usable: boolean;
  principleFailures: number;
  reviews: number;
  inventedLinks: number;
  /** Usable, every expectation met and no principle failure. */
  passed: boolean;
  usage: Usage | null;
  latencyMs: number | null;
}

export function scoreRun(goldenCase: GoldenCase, run: RecordedRun): CaseScore {
  if (!goldenCase.fixture) throw new Error(`Golden case ${goldenCase.id} has no fixture to score against`);
  const firstTry = scoreAnswer(goldenCase.fixture, run.firstTry);
  const final = run.repaired ? scoreAnswer(goldenCase.fixture, run.repaired) : firstTry;
  const fails = final.principles.filter((check) => check.status === "fail");
  const usable = final.schemaValid && final.checkIssues.length === 0;
  return {
    caseId: run.caseId,
    route: run.route,
    firstTry,
    final,
    firstTryValid: firstTry.schemaValid,
    usable,
    principleFailures: fails.length,
    reviews: final.principles.filter((check) => check.status === "review").length,
    inventedLinks: fails.filter((check) => check.check === "no_invented_links").length,
    passed: usable && fails.length === 0 && final.expectations.every((expectation) => expectation.ok),
    usage: run.usage ?? null,
    latencyMs: run.latencyMs ?? null,
  };
}

/** Prices per million tokens for one route, from the provider's page on the day of the spike. */
export interface RoutePrice {
  inputPerMillion: number;
  /** Visible output and reasoning tokens are both billed as output. */
  outputPerMillion: number;
}

export interface RouteSummary {
  route: string;
  cases: number;
  firstTryValidity: number;
  usableRate: number;
  passRate: number;
  expectationsMet: number;
  principleFailures: number;
  reviews: number;
  inventedLinks: number;
  /** Mean of the blind 1 to 5 rubric scores given for this route, or null without any. */
  meanRubric: number | null;
  costUsd: number | null;
  meanLatencyMs: number | null;
}

function mean(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Cost of one run's tokens at a route's prices. */
export function runCost(usage: Usage, price: RoutePrice): number {
  return (usage.input * price.inputPerMillion + (usage.output + usage.reasoning) * price.outputPerMillion) / 1_000_000;
}

/** Per-route totals over scored cases. `rubric` is route → case id → mean blind score (1 to 5). */
export function summarizeRoutes(
  scores: readonly CaseScore[],
  options: { rubric?: Record<string, Record<string, number>>; prices?: Record<string, RoutePrice> } = {},
): RouteSummary[] {
  const routes = [...new Set(scores.map((score) => score.route))];
  return routes.map((route) => {
    const mine = scores.filter((score) => score.route === route);
    const expectations = mine.flatMap((score) => score.final.expectations);
    const price = options.prices?.[route];
    const costed = mine.filter((score) => score.usage !== null);
    const rubric = options.rubric?.[route];
    return {
      route,
      cases: mine.length,
      firstTryValidity: mine.filter((score) => score.firstTryValid).length / mine.length,
      usableRate: mine.filter((score) => score.usable).length / mine.length,
      passRate: mine.filter((score) => score.passed).length / mine.length,
      expectationsMet: expectations.length === 0 ? 1 : expectations.filter((expectation) => expectation.ok).length / expectations.length,
      principleFailures: mine.reduce((sum, score) => sum + score.principleFailures, 0),
      reviews: mine.reduce((sum, score) => sum + score.reviews, 0),
      inventedLinks: mine.reduce((sum, score) => sum + score.inventedLinks, 0),
      meanRubric: rubric ? mean(mine.flatMap((score) => (score.caseId in rubric ? [rubric[score.caseId]] : []))) : null,
      costUsd: price && costed.length > 0 ? costed.reduce((sum, score) => sum + runCost(score.usage!, price), 0) : null,
      meanLatencyMs: mean(mine.flatMap((score) => (score.latencyMs === null ? [] : [score.latencyMs]))),
    };
  });
}

export interface DecisionRule {
  /** How far below the best mean rubric a route may be. */
  maxRubricGap: number;
  /** The least share of answers that must be schema-valid on the first try. */
  minFirstTryValidity: number;
}

/** BRANCH_AI_PLAN §7.2: within 0.3 rubric points of the best, at least 95% valid first try. */
export const DECISION_RULE: DecisionRule = { maxRubricGap: 0.3, minFirstTryValidity: 0.95 };

export interface Decision {
  /** The route to choose, or null when none qualifies. */
  route: string | null;
  /** Why each route that was not chosen was left out. */
  rejected: { route: string; reasons: string[] }[];
}

/**
 * The spike's decision rule: among routes with rubric scores, at least the minimum first-try
 * validity and no principle failures, keep those within the gap of the best mean rubric, and
 * take the cheapest (a route without a cost counts as the most expensive).
 */
export function chooseRoute(summaries: readonly RouteSummary[], rule: DecisionRule = DECISION_RULE): Decision {
  const scored = summaries.filter((summary) => summary.meanRubric !== null);
  const best = Math.max(...scored.map((summary) => summary.meanRubric!));
  const rejected: Decision["rejected"] = [];
  const eligible: RouteSummary[] = [];
  for (const summary of summaries) {
    const reasons: string[] = [];
    if (summary.meanRubric === null) reasons.push("no rubric scores");
    else if (summary.meanRubric < best - rule.maxRubricGap) reasons.push(`rubric ${summary.meanRubric.toFixed(2)} is more than ${rule.maxRubricGap} below the best (${best.toFixed(2)})`);
    if (summary.firstTryValidity < rule.minFirstTryValidity) {
      reasons.push(`first-try schema validity ${(summary.firstTryValidity * 100).toFixed(0)}% is under ${(rule.minFirstTryValidity * 100).toFixed(0)}%`);
    }
    if (summary.principleFailures > 0) reasons.push(`${summary.principleFailures} principle failures`);
    if (reasons.length > 0) rejected.push({ route: summary.route, reasons });
    else eligible.push(summary);
  }
  const cost = (summary: RouteSummary) => summary.costUsd ?? Number.POSITIVE_INFINITY;
  eligible.sort((a, b) => cost(a) - cost(b) || (b.meanRubric ?? 0) - (a.meanRubric ?? 0));
  const [chosen, ...others] = eligible;
  for (const other of others) rejected.push({ route: other.route, reasons: [`costs more than ${chosen.route}`] });
  return { route: chosen?.route ?? null, rejected };
}
