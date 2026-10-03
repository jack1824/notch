import type { DateString, TechPack, UUID } from "../types";

// The fittings record (docs/DATA_MODEL.md, table "fittings"; docs/BRANCH_AI_PLAN.md §5.6,
// lines 167-171, and §8, line 278) and the shapes of the fitting comparison
// (FitLog.dc.html; compare.ts). Keys are snake_case, as the columns.
//
// What was measured at a fitting is kept in `measured` (FitMeasured, point code to cm, measured
// on the toile in the tech pack's sample size; added by the store's step 4), and the
// comparison takes it as its input. The mockup's fitting meta, "Muslin toile" and "Denim
// sample" (FitLog.dc.html:61, :92-94), has no column.

/** A row of `fittings`: fit 1, 2, 3 of one look. */
export interface Fitting {
  id: UUID;
  project_id: UUID;
  /** The look's number in the range plan (src/lib/range). */
  look_no: number;
  /** 1, 2, 3... within the look. */
  fit_no: number;
  fitted_on: DateString;
  /**
   * Front, side and back, in that order (fitPhotos): each slot keeps its view, so a slot with
   * no photo, or whose photo was deleted, is null (step 5) and the later views do not shift.
   */
  photo_item_ids: (UUID | null)[];
  /** One issue per line; the Fit Log numbers them (FitLog.dc.html:73-76). */
  issues: string;
  /** One change per line (FitLog.dc.html:77-80). */
  changes: string;
  next_steps: string;
  /** What was measured on the toile, point code to cm; {} until something is measured (cleanMeasured). */
  measured: FitMeasured;
}

/** The photo views, in the order photo_item_ids keeps them (docs/BRANCH_AI_PLAN.md:168). */
export const PHOTO_VIEWS = ["front", "side", "back"] as const;

export type PhotoView = (typeof PHOTO_VIEWS)[number];

/** Point of measure code ("A") to the cm measured on the toile. */
export type FitMeasured = Partial<Record<string, number>>;

/** A fitting with what was measured at it. */
export interface MeasuredFit {
  fit_no: number;
  measured: FitMeasured;
}

/** What a fitting is checked against: the look's tech pack, at its sample size. */
export type FitSpec = Pick<TechPack, "measurements" | "sample_size">;

/**
 * One point at one fitting: in tolerance, over or under it, not measured, or with no spec
 * value at the sample size to check against.
 */
export type PointStatus = "in" | "over" | "under" | "not_measured" | "no_spec";

export interface PointCheck {
  code: string;
  name: string;
  /** The tech pack's value at the sample size, cm. */
  spec: number | null;
  /** ± cm. */
  tolerance: number;
  measured: number | null;
  /** measured − spec, cm, to a hundredth. */
  delta: number | null;
  status: PointStatus;
}

/**
 * How a point changed between two fittings. When it cannot be compared, says why:
 * "no_spec" when the tech pack has no value at the sample size (the same for both fittings,
 * measured or not), "not_measured" when either fitting did not measure it.
 */
export type PointMovement = "moved_in" | "moved_out" | "stayed_in" | "stayed_out" | "not_measured" | "no_spec";

/** Whether the later fitting is nearer the spec. */
export type PointTrend = "closer" | "further" | "same";

export interface PointComparison {
  code: string;
  name: string;
  spec: number | null;
  tolerance: number;
  before: PointCheck;
  after: PointCheck;
  /** after.measured − before.measured, cm; null unless both were measured. */
  change: number | null;
  movement: PointMovement;
  /** null unless both fittings were checked against a spec. */
  trend: PointTrend | null;
}

export interface FitCheckSummary {
  points: number;
  measured: number;
  inTolerance: number;
  outOfTolerance: number;
  notMeasured: number;
  noSpec: number;
}

export interface FitComparison {
  /** The earlier fitting's number. */
  before_fit_no: number;
  after_fit_no: number;
  sample_size: string;
  points: PointComparison[];
  summary: {
    movedIn: number;
    movedOut: number;
    stayedIn: number;
    stayedOut: number;
    /** Points one of the fittings did not measure. */
    notMeasured: number;
    /** Points with no spec at the sample size. */
    noSpec: number;
    before: FitCheckSummary;
    after: FitCheckSummary;
  };
}
