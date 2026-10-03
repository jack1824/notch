"use client";

import { CircleAlert, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Tabs } from "radix-ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { removeCraftStudy, saveCraftStudy, setCraftStudyInPortfolio } from "@/app/studio/crafts/actions";
import { createAutosave, type SaveState } from "@/components/studio/tech-pack/autosave";
import { Button } from "@/components/ui/Button";
import { Field, TextArea } from "@/components/ui/Field";
import { Sheet } from "@/components/ui/Sheet";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import {
  CRAFT_SECTIONS,
  META_SEPARATOR,
  addStep,
  canPublish,
  craftChecks,
  craftMeta,
  craftTitle,
  errorsBySection,
  hasOwnText,
  moveStep,
  newArtisan,
  newMotif,
  stepNumber,
  type Artisan,
  type CraftCheck,
  type CraftDoc,
  type CraftMotif,
  type CraftStep,
} from "@/lib/crafts";
import type { CraftStudyView } from "@/lib/data/crafts";
import { SAVE_FAILED, settle } from "@/lib/saving";
import { ArtisansSection } from "./ArtisansSection";
import { CraftAside } from "./CraftAside";
import { CheckSummary, CraftCheckList } from "./CraftCheckList";
import { DetailsSheet } from "./DetailsSheet";
import {
  ADD_BUTTON_ID,
  fieldId,
  fieldsOf,
  focusIndexAfterRemove,
  removeAt,
  stepHasContent,
  tabOf,
  updateAt,
} from "./model";
import { MotifsSection } from "./MotifsSection";
import { PhotoSheet, type PictureOption } from "./PhotoSheet";
import { PortfolioToggle } from "./PortfolioToggle";
import { PublicView } from "./PublicView";
import { StepsSection } from "./StepsSection";

// One craft study (docs/SCREENS.md §19; docs/BRANCH_AI_PLAN.md §4.5; the approved mockup
// docs/mockups/CraftDoc.dc.html): the header with the context line, the title and the mono
// facts, "Add to portfolio as a chapter" (it opens the check, the public-safe preview and the
// "Add to my portfolio page" switch) and "Add a step"; the five tabs (Process, Artisans,
// Tools and materials, Motifs, Design interventions); and on the right the artisans with
// their consent, the motifs recorded and the portfolio check with the same switch.
//
// The study is a document the student writes into: every field edits in place and saves once
// typing pauses (or at once for a structural change: a step added, moved or removed, consent,
// photos), one save at a time, the latest always winning (the tech pack's autosave). The rules
// are the engine's (src/lib/crafts): placeholders stay until the student writes ("[as told by
// the artisan]"), nothing is invented for them, consent is theirs to record, and the public
// view drops every artisan without it. A check points at its field; choosing one opens the
// right tab and puts the cursor there.
//
// From 1280 it is the mockup: the page fills the viewport, the tab content and the right column
// scroll on their own. Narrower, the right column follows the content and the page scrolls.

export interface CraftStudyProps {
  view: CraftStudyView;
}

type TabKey = (typeof CRAFT_SECTIONS)[number]["key"];

interface Confirm {
  title: string;
  description: string;
  action: string;
  run: () => void;
}

/** Edits save once typing pauses this long. */
const SAVE_DELAY = 700;
const SAVE_LINE: Record<SaveState, string> = { idle: "", saving: "Saving", saved: "Saved", failed: "Not saved" };
const PAD_X = "px-4 sm:px-5 lg:px-7";

/** Focuses a field by id, or the first control inside it (a consent choice); false when it is not there yet. */
function focusField(id: string): boolean {
  const element = document.getElementById(id);
  if (!element) return false;
  const target = element.matches("input, textarea, select, button")
    ? element
    : element.querySelector<HTMLElement>("[aria-checked=true], input, textarea, button");
  target?.focus();
  target?.scrollIntoView({ block: "center" });
  return true;
}

export function CraftStudy({ view }: CraftStudyProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { limits } = view;

  // The study as the student edits it; later renders bring the saved copy, but this stays the
  // source, as it may already hold newer edits.
  const [doc, setDoc] = useState<CraftDoc>(view.doc);
  const docRef = useRef<CraftDoc>(view.doc);
  // Stable keys for the steps, artisans and motifs, so a moved step keeps its fields and focus
  // follows it, and a removed one takes its controls with it (focus then goes where we send it).
  const [stepKeys, setStepKeys] = useState<string[]>(() => view.doc.steps.map((_, i) => `step-${i}`));
  const [artisanKeys, setArtisanKeys] = useState<string[]>(() => view.doc.artisans.map((_, i) => `artisan-${i}`));
  const [motifKeys, setMotifKeys] = useState<string[]>(() => view.doc.motifs.map((_, i) => `motif-${i}`));
  const nextKey = useRef(Math.max(view.doc.steps.length, view.doc.artisans.length, view.doc.motifs.length));
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [autosave] = useState(() => {
    // Once the study is deleted, a save still waiting has nothing to save to.
    const state = { deleted: false };
    const saver = createAutosave<CraftDoc>({
      delay: SAVE_DELAY,
      save: (latest) =>
        state.deleted ? Promise.resolve({ ok: true as const }) : saveCraftStudy(latest.id, fieldsOf(latest)),
      onState: setSaveState,
      onError: (error) => toast({ title: error }),
      fallbackError: SAVE_FAILED,
    });
    return { ...saver, stop: () => (state.deleted = true) };
  });

  const [tab, setTab] = useState<TabKey>("process");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [photos, setPhotos] = useState<{ kind: "step" | "motif"; index: number } | null>(null);
  const [uploaded, setUploaded] = useState<PictureOption[]>([]);
  const [deleting, setDeleting] = useState(false);
  // Whether the study is on the portfolio page: shown at once, put back if the save fails.
  const [inPortfolio, setInPortfolio] = useState(view.doc.added_to_portfolio);
  const [portfolioBusy, setPortfolioBusy] = useState(false);
  // A field to focus once the tab or sheet holding it has rendered. A new object each time, so
  // asking again for a field on the tab already open still focuses it.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const focusSoon = (id: string) => setFocusRequest({ id });
  /** Once item `index` of a list is gone: the item that took its place, the one before, or the add button. */
  const focusAfterRemove = (list: keyof typeof ADD_BUTTON_ID, field: string, index: number, remaining: number) => {
    const next = focusIndexAfterRemove(index, remaining);
    focusSoon(next === null ? ADD_BUTTON_ID[list] : fieldId(`${list}.${next}.${field}`));
  };

  const checks = useMemo(() => craftChecks(doc, { today: view.today }), [doc, view.today]);
  const errors = useMemo(() => errorsBySection(checks), [checks]);
  const pictures = useMemo(
    () => new Map<string, PictureOption>([...view.pictures, ...uploaded].map((picture) => [picture.id, picture])),
    [view.pictures, uploaded],
  );

  // A tab that was closed mounts its content a moment after it opens, so the field may need a
  // frame or two to appear.
  useEffect(() => {
    if (!focusRequest) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      if (focusField(focusRequest.id) || ++tries > 10) return;
      frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [focusRequest]);

  // A save still waiting goes now when the page is hidden or the study closes.
  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === "hidden") autosave.flush();
    }
    window.addEventListener("pagehide", autosave.flush);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", autosave.flush);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      autosave.flush();
    };
  }, [autosave]);

  const edit = useCallback(
    (recipe: (current: CraftDoc) => CraftDoc, now = false) => {
      const next = recipe(docRef.current);
      docRef.current = next;
      setDoc(next);
      autosave.changed(next, now);
    },
    [autosave],
  );

  // ---------------------------------------------------------------------------------------
  // Steps
  // ---------------------------------------------------------------------------------------

  function addNewStep() {
    const key = `step-${nextKey.current++}`;
    const index = docRef.current.steps.length;
    setStepKeys((keys) => [...keys, key]);
    edit((current) => addStep(current), true);
    setTab("process");
    focusSoon(fieldId(`steps.${index}.title`));
  }

  function changeStep(index: number, patch: Partial<CraftStep>) {
    edit((current) => ({ ...current, steps: updateAt(current.steps, index, patch) }));
  }

  function move(from: number, to: number) {
    const key = stepKeys[from];
    setStepKeys((keys) => {
      const next = [...keys];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    edit((current) => moveStep(current, from, to), true);
    // Focus stays on the step that moved, on the same button.
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(`[data-step="${key}"] [data-action="${to < from ? "up" : "down"}"]`)?.focus();
    });
  }

  function removeStep(index: number) {
    const drop = () => {
      const remaining = docRef.current.steps.length - 1;
      setStepKeys((keys) => removeAt(keys, index));
      edit((current) => ({ ...current, steps: removeAt(current.steps, index) }), true);
      focusAfterRemove("steps", "title", index, remaining);
    };
    const step = docRef.current.steps[index];
    if (!step || !stepHasContent(step)) return drop();
    setConfirm({
      title: `Remove step ${stepNumber(index)}?`,
      description: `${step.title.trim() || "This step"} and its notes go from the study. Its photos stay in your Swatchbook.`,
      action: "Remove step",
      run: drop,
    });
  }

  // ---------------------------------------------------------------------------------------
  // Artisans and motifs
  // ---------------------------------------------------------------------------------------

  function addArtisan() {
    const index = docRef.current.artisans.length;
    if (index >= limits.artisans) return;
    setArtisanKeys((keys) => [...keys, `artisan-${nextKey.current++}`]);
    edit((current) => ({ ...current, artisans: [...current.artisans, newArtisan()] }), true);
    setTab("artisans");
    focusSoon(fieldId(`artisans.${index}.name`));
  }

  function changeArtisan(index: number, patch: Partial<Artisan>) {
    edit((current) => ({ ...current, artisans: updateAt(current.artisans, index, patch) }));
  }

  function removeArtisan(index: number) {
    const artisan = docRef.current.artisans[index];
    setConfirm({
      title: `Remove artisan ${index + 1}?`,
      description: `${artisan?.role.trim() || "This artisan"} goes from the study, with the consent you recorded.`,
      action: "Remove artisan",
      run: () => {
        const remaining = docRef.current.artisans.length - 1;
        setArtisanKeys((keys) => removeAt(keys, index));
        edit((current) => ({ ...current, artisans: removeAt(current.artisans, index) }), true);
        focusAfterRemove("artisans", "name", index, remaining);
      },
    });
  }

  function addMotif() {
    const index = docRef.current.motifs.length;
    if (index >= limits.motifs) return;
    setMotifKeys((keys) => [...keys, `motif-${nextKey.current++}`]);
    edit((current) => ({ ...current, motifs: [...current.motifs, newMotif()] }), true);
    setTab("motifs");
    focusSoon(fieldId(`motifs.${index}.name`));
  }

  function changeMotif(index: number, patch: Partial<CraftMotif>) {
    edit((current) => ({ ...current, motifs: updateAt(current.motifs, index, patch) }));
  }

  function removeMotif(index: number) {
    const motif = docRef.current.motifs[index];
    const drop = () => {
      const remaining = docRef.current.motifs.length - 1;
      setMotifKeys((keys) => removeAt(keys, index));
      edit((current) => ({ ...current, motifs: removeAt(current.motifs, index) }), true);
      focusAfterRemove("motifs", "name", index, remaining);
    };
    if (!motif || (!motif.name.trim() && !motif.item_id && !hasOwnText(motif.meaning_as_told))) return drop();
    setConfirm({
      title: `Remove motif ${index + 1}?`,
      description: `${motif.name.trim() || "This motif"} and its meaning go from the study.`,
      action: "Remove motif",
      run: drop,
    });
  }

  // ---------------------------------------------------------------------------------------
  // Checks, portfolio, delete
  // ---------------------------------------------------------------------------------------

  function goTo(check: CraftCheck) {
    setPortfolioOpen(false);
    const target = tabOf(check.section);
    if (target) setTab(target);
    else setDetailsOpen(true);
    focusSoon(fieldId(check.field));
  }

  async function deleteStudy() {
    if (deleting) return;
    setDeleting(true);
    const result = await settle(removeCraftStudy(doc.id));
    if (!result.ok) {
      setDeleting(false);
      toast({ title: result.error });
      return;
    }
    autosave.stop();
    toast({ title: "Craft study deleted" });
    router.push("/studio/crafts");
  }

  async function changePortfolio(added: boolean) {
    if (portfolioBusy) return;
    // The server checks the study as saved, so an edit still waiting goes first (server
    // actions run one at a time, in the order they are sent).
    autosave.flush();
    setPortfolioBusy(true);
    setInPortfolio(added);
    const result = await settle(setCraftStudyInPortfolio(doc.id, added));
    setPortfolioBusy(false);
    if (!result.ok) {
      setInPortfolio(!added);
      toast({ title: result.error });
    }
  }

  const photoTarget = photos
    ? photos.kind === "step"
      ? { title: `Photos for step ${stepNumber(photos.index)}`, ids: doc.steps[photos.index]?.photo_item_ids ?? [] }
      : {
          title: `Photo of motif ${photos.index + 1}`,
          ids: doc.motifs[photos.index]?.item_id ? [doc.motifs[photos.index].item_id as string] : [],
        }
    : null;

  function setPhotoIds(ids: string[]) {
    if (!photos) return;
    if (photos.kind === "step") changeStepNow(photos.index, ids);
    else
      edit(
        (current) => ({ ...current, motifs: updateAt(current.motifs, photos.index, { item_id: ids[0] ?? null }) }),
        true,
      );
  }

  function changeStepNow(index: number, ids: string[]) {
    edit((current) => ({ ...current, steps: updateAt(current.steps, index, { photo_item_ids: ids }) }), true);
  }

  // The picker: photos uploaded here first, then the project's and the rest of the student's.
  const pickerPictures = useMemo(() => {
    const seen = new Set(uploaded.map((picture) => picture.id));
    return [...uploaded, ...view.pictures.filter((picture) => !seen.has(picture.id))];
  }, [uploaded, view.pictures]);

  const ready = canPublish(checks);
  const [contextLead, ...contextRest] = view.context.split(META_SEPARATOR);
  const errorChecks = checks.filter((check) => check.level === "error");
  const portfolio = {
    added: inPortfolio,
    busy: portfolioBusy,
    ready,
    project: view.project,
    consented: doc.artisans.filter((artisan) => artisan.consent).length,
    onChange: (added: boolean) => void changePortfolio(added),
  };

  return (
    <div className="flex flex-col xl:h-dvh">
      <header className={cx("flex flex-col gap-4 pt-5 xl:flex-row xl:items-end xl:gap-3 lg:pt-5.5", PAD_X)}>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-13 whitespace-pre-wrap text-ink-2">
            <Link href="/studio/crafts" className="touch-target transition-colors hover:text-ink hover:underline">
              {contextLead === "Craft study" ? "Craft studies" : contextLead}
            </Link>
            {contextRest.length > 0 ? `${META_SEPARATOR}${contextRest.join(META_SEPARATOR)}` : null}
          </p>
          <h1 className="font-serif text-34 leading-none md:text-44">{craftTitle(doc)}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
            <p className="font-mono text-12 whitespace-pre-wrap text-ink-2">{craftMeta(doc).join(META_SEPARATOR)}</p>
            <button
              type="button"
              onClick={() => setDetailsOpen(true)}
              className="touch-target flex cursor-pointer items-center gap-1.5 text-13 font-semibold text-indigo transition-colors hover:text-indigo-hover"
            >
              <Pencil size={14} strokeWidth={1.75} aria-hidden />
              Edit details
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p
            role="status"
            className={cx(
              "flex items-center gap-1.5 text-13 whitespace-nowrap empty:hidden",
              saveState === "failed" ? "font-semibold text-ink" : "text-chalk",
            )}
          >
            {saveState === "failed" ? (
              <CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
            ) : null}
            {SAVE_LINE[saveState]}
          </p>
          {/* The mockup's "Add to portfolio as a chapter": it opens the check and the
              public-safe preview, where the student adds the study (or takes it off). */}
          <Button variant="outline" size="md" onClick={() => setPortfolioOpen(true)}>
            {inPortfolio ? "Your portfolio chapter" : "Add to portfolio as a chapter"}
          </Button>
          <Button
            variant="primary"
            size="md"
            icon={Plus}
            aria-disabled={doc.steps.length >= limits.steps || undefined}
            onClick={addNewStep}
          >
            Add a step
          </Button>
        </div>
      </header>

      <Tabs.Root
        value={tab}
        onValueChange={(value) => setTab(value as TabKey)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <Tabs.List
          aria-label="Sections"
          className={cx("flex shrink-0 gap-1 overflow-x-auto border-b border-line pt-3", PAD_X)}
        >
          {CRAFT_SECTIONS.map((section) => {
            const count = errors[section.key];
            return (
              <Tabs.Trigger
                key={section.key}
                value={section.key}
                className={cx(
                  // relative: the hidden "things to fix" words are placed against the tab, so
                  // the tab list's scrolling clips them and they never widen the page.
                  "relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 border-b-2 border-transparent px-3.5 text-14 whitespace-nowrap text-ink-2 transition-colors",
                  "hover:text-ink focus-visible:-outline-offset-2 pointer-coarse:h-11",
                  "data-[state=active]:border-ink data-[state=active]:text-ink",
                )}
              >
                <span className="grid">
                  {/* The bold copy holds the width, so the tabs do not shift when one turns bold. */}
                  <span aria-hidden="true" className="invisible col-start-1 row-start-1 font-semibold">
                    {section.label}
                  </span>
                  <span className={cx("col-start-1 row-start-1", tab === section.key && "font-semibold")}>
                    {section.label}
                  </span>
                </span>
                {count > 0 ? (
                  <span className="font-mono text-12 text-error">
                    {count}
                    <span className="sr-only"> {count === 1 ? "thing" : "things"} to fix</span>
                  </span>
                ) : null}
              </Tabs.Trigger>
            );
          })}
        </Tabs.List>

        <div className={cx("flex min-h-0 flex-1 flex-col gap-5 py-5 xl:flex-row", PAD_X)}>
          <div className="relative min-w-0 flex-1 xl:overflow-y-auto xl:pr-2">
            <Tabs.Content value="process" className="focus-visible:-outline-offset-2">
              <StepsSection
                steps={doc.steps}
                keys={stepKeys}
                pictures={pictures}
                limits={limits}
                onChange={changeStep}
                onMove={move}
                onRemove={removeStep}
                onPhotos={(index) => setPhotos({ kind: "step", index })}
                onAdd={addNewStep}
              />
            </Tabs.Content>
            <Tabs.Content value="artisans" className="focus-visible:-outline-offset-2">
              <ArtisansSection
                artisans={doc.artisans}
                keys={artisanKeys}
                max={limits.artisans}
                limits={limits}
                onChange={changeArtisan}
                onConsent={(index, consent) =>
                  edit((current) => ({ ...current, artisans: updateAt(current.artisans, index, { consent }) }), true)
                }
                onRemove={removeArtisan}
                onAdd={addArtisan}
              />
            </Tabs.Content>
            <Tabs.Content value="tools" className="focus-visible:-outline-offset-2">
              <Field
                label="Tools and materials"
                labelStyle="strong"
                hint="What the artisans use, in their words where you can."
                hintId="craft-tools-hint"
                className="max-w-[720px]"
              >
                <TextArea
                  id={fieldId("tools")}
                  rows={10}
                  maxLength={limits.text}
                  value={doc.tools}
                  aria-describedby="craft-tools-hint"
                  onChange={(event) => edit((current) => ({ ...current, tools: event.target.value }))}
                />
              </Field>
            </Tabs.Content>
            <Tabs.Content value="motifs" className="focus-visible:-outline-offset-2">
              <MotifsSection
                motifs={doc.motifs}
                keys={motifKeys}
                pictures={pictures}
                max={limits.motifs}
                limits={limits}
                onChange={changeMotif}
                onRemove={removeMotif}
                onPhoto={(index) => setPhotos({ kind: "motif", index })}
                onAdd={addMotif}
              />
            </Tabs.Content>
            <Tabs.Content value="interventions" className="focus-visible:-outline-offset-2">
              <Field
                label="Your design interventions"
                labelStyle="strong"
                hint="Your own ideas for working with this craft. Keep them apart from what the artisans told you."
                hintId="craft-interventions-hint"
                className="max-w-[720px]"
              >
                <TextArea
                  id={fieldId("interventions")}
                  rows={10}
                  maxLength={limits.text}
                  value={doc.interventions}
                  aria-describedby="craft-interventions-hint"
                  onChange={(event) => edit((current) => ({ ...current, interventions: event.target.value }))}
                />
              </Field>
            </Tabs.Content>
          </div>

          <CraftAside
            doc={doc}
            checks={checks}
            pictures={pictures}
            onArtisan={(index) => {
              setTab("artisans");
              focusSoon(fieldId(`artisans.${index}.name`));
            }}
            onAddArtisan={addArtisan}
            onMotifs={() => setTab("motifs")}
            onCheck={goTo}
            onPublicView={() => setPortfolioOpen(true)}
            portfolio={<PortfolioToggle id="craft-portfolio-aside" {...portfolio} />}
            className="relative xl:w-[340px] xl:shrink-0 xl:overflow-y-auto"
          />
        </div>
      </Tabs.Root>

      <Sheet open={portfolioOpen} onOpenChange={setPortfolioOpen} title="Portfolio chapter" size="md">
        <CheckSummary checks={checks} />
        {ready ? (
          <p className="text-14 leading-normal text-ink-2">
            Nothing private or unfinished is left in it. This is what your portfolio would show.
          </p>
        ) : (
          <>
            <p className="text-14 leading-normal text-ink-2">
              Your portfolio never shows placeholders, or artisans without recorded consent. Fix these first:
            </p>
            <CraftCheckList checks={errorChecks} onGo={goTo} limit={6} />
          </>
        )}
        <PortfolioToggle id="craft-portfolio-sheet" links {...portfolio} className="border-y border-line py-3.5" />
        <h3 className="pt-1 text-14 font-semibold">What your portfolio would show</h3>
        <PublicView doc={doc} />
        {view.project ? (
          <Link
            href={view.project.href}
            className="touch-target self-start text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
          >
            Open {view.project.title.split(",")[0]} on the Workbench
          </Link>
        ) : null}
      </Sheet>

      <DetailsSheet
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
        doc={doc}
        maxLine={limits.line}
        onChange={(patch) => edit((current) => ({ ...current, ...patch }), "visited_on" in patch)}
        onDelete={() => void deleteStudy()}
        deleting={deleting}
      />

      {photos && photoTarget ? (
        <PhotoSheet
          open
          onOpenChange={(open) => (open ? undefined : setPhotos(null))}
          title={photoTarget.title}
          mode={photos.kind === "step" ? "many" : "one"}
          selected={photoTarget.ids}
          max={photos.kind === "step" ? limits.photos : 1}
          pictures={pickerPictures}
          onChange={setPhotoIds}
          onUploaded={(picture) => setUploaded((list) => [picture, ...list])}
          projectId={view.project?.id ?? null}
          stage={view.uploadStage}
        />
      ) : null}

      <Sheet
        open={confirm !== null}
        onOpenChange={(open) => (open ? undefined : setConfirm(null))}
        title={confirm?.title ?? ""}
        description={confirm?.description}
      >
        <div className="flex flex-wrap gap-3">
          <Button
            variant="dark"
            size="md"
            onClick={() => {
              confirm?.run();
              setConfirm(null);
            }}
          >
            {confirm?.action ?? "Remove"}
          </Button>
          <Button variant="outline" size="md" onClick={() => setConfirm(null)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
