"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type ComponentProps } from "react";
import { Select } from "@/components/ui/Field";
import { GarmentPlaceholder } from "@/components/ui/GarmentPlaceholder";
import { cx } from "@/lib/cx";
import type { StudioPictureView, StudioProjectRef, ToolProjectView } from "@/lib/data/studio";
import type { UUID } from "@/lib/types";

// The generator's left pane, "Your files" (Generator.dc.html:30-39): the project switcher,
// the project's pictures, the palette pulled from them and "Add photos or sketches". Photos
// the student adds show as tiles straight away (object URLs, released when the pane goes);
// they are kept in this pane's state until uploads are stored (M5).

const GENERATOR_HREF = "/studio/tools/portfolio-generator";

interface AddedFile {
  id: number;
  url: string;
  name: string;
}

export interface GeneratorFilesProps extends ComponentProps<"aside"> {
  project: ToolProjectView;
  projects: StudioProjectRef[];
  files: StudioPictureView[];
  /** The final look, drawn with its garment flat. */
  heroId: UUID | null;
}

export function GeneratorFiles({ project, projects, files, heroId, className, ...props }: GeneratorFilesProps) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [added, setAdded] = useState<AddedFile[]>([]);
  const nextId = useRef(0);
  const urls = useRef<string[]>([]);

  // Release every object URL made here when the pane unmounts (the page, or a switch to
  // another project, which remounts the generator).
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    const next = chosen.map((file) => ({ id: nextId.current++, url: URL.createObjectURL(file), name: file.name }));
    urls.current.push(...next.map((file) => file.url));
    setAdded((list) => [...list, ...next]);
    // Let the same file be chosen again.
    event.target.value = "";
  }

  const shortTitle = project.title.split(",")[0].trim();
  const count = files.length + added.length;

  return (
    <aside aria-label="Your files" className={cx("flex flex-col gap-3", className)} {...props}>
      <Select
        size="md"
        fill="paper"
        aria-label="Project"
        defaultValue={project.id}
        onChange={(event) => router.push(`${GENERATOR_HREF}?project=${encodeURIComponent(event.target.value)}`)}
      >
        {projects.map((option) => (
          <option key={option.id} value={option.id}>
            {option.title}
          </option>
        ))}
      </Select>

      <p className="text-14 font-semibold" aria-live="polite">
        {`${shortTitle}, ${count} ${count === 1 ? "file" : "files"}`}
      </p>

      {count > 0 ? (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-2">
          {files.map((file) => (
            <li key={file.id}>
              {file.garment ? (
                // The final look with its flat; a sketch scan as the outline only
                // (Swatchbook.dc.html:63).
                <GarmentPlaceholder
                  garment={file.garment}
                  color={file.color}
                  label={file.label}
                  detail={file.id === heroId}
                  strokeWidth={2.5}
                  className="h-20"
                />
              ) : (
                <div role="img" aria-label={file.label} className="h-20" style={{ backgroundColor: file.color }} />
              )}
            </li>
          ))}
          {added.map((file) => (
            <li key={`added-${file.id}`} className="h-20 bg-paper-2">
              {/* A local object URL, which next/image cannot optimize; sized by its tile. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={file.url} alt={file.name} className="block size-full object-cover" />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-13 text-ink-2">No photos yet. Add your looks and sketches to lay them out.</p>
      )}

      <p className="text-13 text-ink-2">Backgrounds are removed when you export. Palette pulled from your images.</p>

      {project.palette.length > 0 ? (
        <>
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
