import type { AdFormat, AssetKind, AssetSettings, AssetStatus, CameraMove, GeneratedAsset, Profile, UUID } from "../types";
import { EditError, type EditContext } from "./edits";
import type { Tables } from "./tables";

// Edits to generated_assets (docs/DATA_MODEL.md): what the Studio's tools make from a
// project, such as a rendered motion ad. Pure functions like the ones in ./edits.ts, run by
// a tool's server action inside writeTables; each checks the project is the student's own.

const CAMERAS: readonly CameraMove[] = ["orbit", "push_in", "float", "drift"];
const FORMATS: readonly AdFormat[] = ["reel", "story", "square"];
const LENGTHS: readonly number[] = [6, 10, 15];
const KINDS: readonly AssetKind[] = ["motion_ad", "reel", "pdf"];
const STATUSES: readonly AssetStatus[] = ["rendering", "ready", "failed"];

/** The longest text on an ad (the tool's field stops at 40). */
const AD_TEXT_MAX = 40;

/** Only the settings the table knows, each kept to its allowed values; anything else is dropped. */
export function cleanAssetSettings(settings: AssetSettings): AssetSettings {
  const clean: AssetSettings = {};
  if (settings.camera !== undefined && CAMERAS.includes(settings.camera)) clean.camera = settings.camera;
  if (typeof settings.depth_strength === "number" && Number.isFinite(settings.depth_strength)) {
    clean.depth_strength = Math.round(Math.min(100, Math.max(0, settings.depth_strength)));
  }
  if (typeof settings.text === "string") clean.text = settings.text.replace(/\s+/g, " ").trim().slice(0, AD_TEXT_MAX);
  if (typeof settings.length_s === "number" && LENGTHS.includes(settings.length_s)) clean.length_s = settings.length_s;
  if (settings.format !== undefined && FORMATS.includes(settings.format)) clean.format = settings.format;
  if (typeof settings.credit === "boolean") clean.credit = settings.credit;
  return clean;
}

export interface NewAssetInput {
  /** Chosen by the action before the file is stored, since the file is named by it. */
  id: UUID;
  projectId: UUID;
  kind: AssetKind;
  /** Default "ready": the tools render in the browser and save the finished file. */
  status?: AssetStatus;
  /** "{owner_id}/{asset_id}.{ext}", where saveUpload put the file; null for none yet. */
  storagePath: string | null;
  settings: AssetSettings;
}

/**
 * Adds what a tool made to the student's own project ("Made from this project" on the
 * Workbench reads it). Returns the new row.
 */
export function addGeneratedAsset(t: Tables, owner: Profile, input: NewAssetInput, ctx: EditContext): GeneratedAsset {
  const project = t.projects.find((candidate) => candidate.id === input.projectId && candidate.owner_id === owner.id);
  if (!project) throw new EditError("That project is not in your Studio.");
  if (!KINDS.includes(input.kind)) throw new EditError("That is not something a tool makes.");
  const status = input.status ?? "ready";
  if (!STATUSES.includes(status)) throw new EditError("That is not something a tool makes.");
  if (!input.id || t.generated_assets.some((asset) => asset.id === input.id)) {
    throw new EditError("That was saved already.");
  }
  // The file sits in the student's own folder, named by the asset.
  if (input.storagePath !== null && !input.storagePath.startsWith(`${owner.id}/${input.id}.`)) {
    throw new EditError("That file is not yours to save.");
  }
  const asset: GeneratedAsset = {
    id: input.id,
    owner_id: owner.id,
    project_id: project.id,
    kind: input.kind,
    status,
    storage_path: input.storagePath,
    settings: cleanAssetSettings(input.settings),
    created_at: ctx.now,
  };
  t.generated_assets.push(asset);
  project.updated_at = ctx.now;
  return asset;
}

/**
 * "Remove" under "Made from this project": deletes what a tool made from the student's own
 * project. Returns the removed row, so the caller can delete its file (storage_path).
 */
export function removeGeneratedAsset(t: Tables, owner: Profile, assetId: UUID, ctx: EditContext): GeneratedAsset {
  const asset = t.generated_assets.find((candidate) => candidate.id === assetId && candidate.owner_id === owner.id);
  if (!asset) throw new EditError("That is not in your Studio.");
  t.generated_assets.splice(t.generated_assets.indexOf(asset), 1);
  const project = t.projects.find((candidate) => candidate.id === asset.project_id && candidate.owner_id === owner.id);
  if (project) project.updated_at = ctx.now;
  return asset;
}
