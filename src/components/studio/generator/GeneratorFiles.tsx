"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from "react";
import { uploadImage } from "@/app/studio/actions";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { useToast } from "@/components/ui/Toast";
import { cx } from "@/lib/cx";
import type { StudioPictureView, StudioProjectRef, ToolProjectView } from "@/lib/data/studio";
import { appendImageFacts, readImage } from "@/lib/image-prep";
import { settle } from "@/lib/saving";
import type { UUID } from "@/lib/types";
import { ProjectSwitcher } from "../ProjectSwitcher";
import { checkChosenFiles, pictureName, refusedToast } from "../workbench/picture-files";

// The generator's left pane, "Your files" (Generator.dc.html:30-39): the project switcher,
// the project's pictures, the palette pulled from them and "Add photos or sketches". Each
// photo the student adds is saved to the Swatchbook and the project's references
// (uploadImage in src/app/studio/actions.ts, one call per photo). A file the store would
// refuse (its type, its size) never shows a tile or joins the count: a toast names it at once.
// The rest show as tiles straight away (an object URL, released when the pane goes), give way
// to the stored picture when the page's files come back with it, and leave with a toast if
// they could not be saved. Stored pictures sit on paper-2, never their own first color: a
// background-removed cut-out would vanish into it.

const GENERATOR_HREF = "/studio/tools/portfolio-generator";

interface AddedFile {
  key: number;
  url: string;
  name: string;
  /** The saved item, once uploadImage answers. */
  itemId: UUID | null;
}

/**
 * Saves one chosen photo (already checked with checkChosenFiles) to the project's references,
 * with its pixel size and named palette read in the browser (readImage; a photo whose colors
 * cannot be read in time saves without them, and the Swatchbook fills them in).
 */
async function upload(file: File, projectId: UUID) {
  const form = new FormData();
  form.set("file", file);
  form.set("source", "upload");
  form.set("projectId", projectId);
  appendImageFacts(form, await readImage(file));
  return settle(uploadImage(form));
}

export interface GeneratorFilesProps extends ComponentProps<"aside"> {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  files: StudioPictureView[];
  /** The final look, drawn with its garment flat. */
  heroId: UUID | null;
}

export function GeneratorFiles({ project, projects, files, heroId, className, ...props }: GeneratorFilesProps) {
  const { toast } = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [added, setAdded] = useState<AddedFile[]>([]);
  const nextKey = useRef(0);
  const urls = useRef<string[]>([]);

  // Release every object URL still held when the pane unmounts (the page, or a switch to
  // another project, which remounts the generator).
  useEffect(() => {
    const held = urls;
    return () => held.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  /** Lets a photo's object URL go once nothing shows it. */
  function release(url: string) {
    if (!urls.current.includes(url)) return;
    URL.revokeObjectURL(url);
    urls.current = urls.current.filter((held) => held !== url);
  }

  // A photo whose stored picture has arrived no longer shows from its file: release it.
  useEffect(() => {
    const stored = new Set(files.map((file) => file.id));
    added.forEach((entry) => {
      if (entry.itemId && stored.has(entry.itemId)) release(entry.url);
    });
  }, [files, added]);

  async function addFiles(event: ChangeEvent<HTMLInputElement>) {
    // Every chosen file is checked before any tile shows, so a refused one (the picker's "All
    // files" lets a PDF through) is never counted and is named in a toast right away.
    const { accepted: chosen, refused } = checkChosenFiles(Array.from(event.target.files ?? []));
    // Let the same file be chosen again.
    event.target.value = "";
    refused.forEach((group) => toast(refusedToast(group)));
    if (chosen.length === 0) return;
    const next: AddedFile[] = chosen.map((file) => ({
      key: nextKey.current++,
      url: URL.createObjectURL(file),
      name: file.name,
      itemId: null,
    }));
    urls.current.push(...next.map((file) => file.url));
    setAdded((list) => [...list, ...next]);
    // One at a time, so they join the references in the order chosen.
    for (const [index, file] of chosen.entries()) {
      const { key, url } = next[index];
      const result = await upload(file, project.id);
      if (result.ok) {
        const itemId = result.value.id;
        setAdded((list) => list.map((entry) => (entry.key === key ? { ...entry, itemId } : entry)));
      } else {
        setAdded((list) => list.filter((entry) => entry.key !== key));
        release(url);
        toast({ title: result.error, description: file.name });
      }
    }
  }

  // An added photo gives way to its stored picture once the page's files include it.
  const fileIds = new Set(files.map((file) => file.id));
  const waiting = added.filter((entry) => !(entry.itemId && fileIds.has(entry.itemId)));
  const shortTitle = project.title.split(",")[0].trim();
  const count = files.length + waiting.length;

  return (
    <aside aria-label="Your files" className={cx("flex flex-col gap-3", className)} {...props}>
      <ProjectSwitcher projects={projects} value={project} basePath={GENERATOR_HREF} className="shrink-0" />

      <p className="text-14 font-semibold" aria-live="polite">
        {`${shortTitle}, ${count} ${count === 1 ? "file" : "files"}`}
      </p>

      {count > 0 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-2">
          {files.map((file) => (
            <li key={file.id}>
              {file.src ? (
                <span className="relative block h-20 overflow-hidden bg-paper-2">
                  <Image src={file.src} alt={pictureName(file)} fill unoptimized className="object-cover" />
                </span>
              ) : file.garment ? (
                // The final look with its flat; a sketch scan as the outline only
                // (Swatchbook.dc.html:63).
                <GarmentPlaceholder
                  garment={file.garment}
                  color={file.color}
                  label={pictureName(file)}
                  detail={file.id === heroId}
                  strokeWidth={2.5}
                  className="h-20"
                />
              ) : (
                <div role="img" aria-label={pictureName(file)} className="h-20" style={{ backgroundColor: file.color }} />
              )}
            </li>
          ))}
          {waiting.map((file) => (
            <li key={`added-${file.key}`} className="h-20 bg-paper-2">
              {/* A local object URL, which next/image cannot optimize; sized by its tile. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={file.url} alt={file.name} className="block size-full object-cover" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-ink-2">No photos yet. Add your looks and sketches to lay them out.</p>
      )}

      {project.palette.length > 0 ? (
        <>
          {/* Nothing here promises background removal: it is not built yet (CLAUDE.md, M7). */}
          <p className="text-13 text-ink-2">Palette pulled from your images.</p>
          <div aria-hidden="true" className="flex gap-1">
            {project.palette.map((color, index) => (
              <span key={`${index}-${color.hex}`} title={color.name} className="h-6 flex-1" style={{ backgroundColor: color.hex }} />
            ))}
          </div>
          <ul aria-label="Palette" className="sr-only">
            {project.palette.map((color, index) => (
              <li key={`${index}-${color.hex}`}>{color.name}</li>
            ))}
          </ul>
        </>
      ) : null}

      <button
        type="button"
        onClick={() => input.current?.click()}
        className="mt-auto h-11 w-full shrink-0 cursor-pointer border border-dashed border-chalk-fixed text-14 text-ink transition-colors hover:bg-paper-2"
      >
        Add photos or sketches
      </button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={addFiles} />
    </aside>
  );
}
