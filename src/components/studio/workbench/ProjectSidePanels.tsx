import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Panel } from "@/components/ui/Panel";
import { cx } from "@/lib/cx";
import type { MadeFromView, WorkbenchProjectView } from "@/lib/data/studio";

// The Workbench's right column (Workbench.dc.html:81-98): what has been made from the
// project, its materials and its collaborators. The parent lays the three panels out: a
// column beside the stage panel from xl, a grid under it below.

const TOOLS = {
  motionAd: "/studio/tools/motion-ad",
  generator: "/studio/tools/portfolio-generator",
} as const;

/** The motion ad tool and the generator open on the project they were reached from. */
function withProject(href: string, projectId: string): string {
  const takesProject = href === TOOLS.motionAd || href === TOOLS.generator;
  return takesProject ? `${href}?project=${encodeURIComponent(projectId)}` : href;
}

const INLINE_LINK =
  "font-semibold text-indigo underline underline-offset-2 transition-colors hover:text-indigo-hover";

// Workbench.dc.html:84-86: 8px above and below, a line on top, 14px at 1.3, 10px apart from
// lg (45px from row to row). Below lg each row is a 44px target on its own.
const ROW = "flex min-h-11 items-center justify-between gap-4 border-t border-line py-2 text-14 leading-[1.3] text-ink lg:min-h-0";

export interface ProjectSidePanelsProps {
  projectId: string;
  /**
   * The motion ad and the generator can open this project (one in progress). They cannot
   * open a finished project or one just made with "New project", so those get no tool links:
   * a link would open another project instead.
   */
  toolsOpen: boolean;
  /** The project's public page, when it has one: where a finished project's PDF comes from. */
  publicHref: string | null;
  madeFrom: MadeFromView[];
  materials: WorkbenchProjectView["materials"];
  collaborators: WorkbenchProjectView["collaborators"];
}

export function ProjectSidePanels({
  projectId,
  toolsOpen,
  publicHref,
  madeFrom,
  materials,
  collaborators,
}: ProjectSidePanelsProps) {
  function rowHref(asset: MadeFromView): string | null {
    if (toolsOpen) return withProject(asset.href, projectId);
    return asset.href === TOOLS.generator ? publicHref : null;
  }

  return (
    <>
      <Panel title="Made from this project" titleSize={16} padding={18} gap={10}>
        {madeFrom.length > 0 ? (
          <ul className="flex flex-col lg:gap-2.5">
            {madeFrom.map((asset) => {
              const href = rowHref(asset);
              const content = (
                <>
                  <span className={href ? "group-hover:underline group-hover:underline-offset-2" : undefined}>
                    {asset.label}
                  </span>
                  <span className="sr-only">, </span>
                  <span className={cx("shrink-0", asset.status === "Ready" ? "text-indigo" : "text-chalk")}>
                    {asset.status}
                  </span>
                </>
              );
              return (
                <li key={asset.id}>
                  {href ? (
                    <Link href={href} className={cx("group", ROW)}>
                      {content}
                    </Link>
                  ) : (
                    <div className={ROW}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : toolsOpen ? (
          <p className="text-14 text-ink-2">
            Nothing yet. Make a{" "}
            <Link href={withProject(TOOLS.motionAd, projectId)} className={INLINE_LINK}>
              motion ad
            </Link>{" "}
            or a{" "}
            <Link href={withProject(TOOLS.generator, projectId)} className={INLINE_LINK}>
              portfolio PDF
            </Link>{" "}
            from this project.
          </p>
        ) : (
          <p className="text-14 text-ink-2">Nothing yet. Motion ads and portfolio PDFs made from this project show here.</p>
        )}
      </Panel>

      <Panel title="Materials" titleSize={16} padding={18} gap={10}>
        {materials.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {materials.map((material) => (
              <li key={material.label} className="flex items-center gap-2.5 text-14">
                <span
                  aria-hidden="true"
                  className="size-8 shrink-0 border border-line forced-color-adjust-none"
                  style={{ backgroundColor: material.color }}
                />
                {material.label}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-14 text-ink-2">Add fabrics and trims as you source them.</p>
        )}
      </Panel>

      <Panel title="Collaborators" titleSize={16} padding={18} gap={10}>
        {collaborators.length > 0 ? (
          <ul className="flex flex-col gap-2.5">
            {collaborators.map((person) => (
              <li key={person.name} className="flex items-center gap-2.5 text-14">
                <Avatar name={person.name} color={person.color} size={32} decorative />
                <span>
                  {person.name}, {person.role}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        <Link
          href="/studio/collaborators"
          className="touch-target self-start text-14 font-semibold text-indigo transition-colors hover:text-indigo-hover"
        >
          Find a stylist or model
        </Link>
      </Panel>
    </>
  );
}
