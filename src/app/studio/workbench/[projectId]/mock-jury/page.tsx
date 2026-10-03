import { notFound, redirect } from "next/navigation";
import { stageCapabilities } from "@/components/studio/assistant/capabilities";
import { getWorkbenchProject } from "@/lib/data/studio";

// /studio/workbench/<projectId>/mock-jury (docs/SCREENS.md §27): mock jury practice lives in
// the Assistant, on the stage that offers it (the final stage, always on). This address opens
// the project there with the drawer on Mock jury (?assistant=mock_jury, read by
// AssistantDrawer). A static route folder, so it wins over the coming-soon [tool] page beside
// it. A project that is not the student's is a 404.

// Spelled out rather than PageProps<...>, so the page type-checks before Next regenerates its
// route types.
interface MockJuryPageProps {
  params: Promise<{ projectId: string }>;
}

export default async function MockJuryPage({ params }: MockJuryPageProps) {
  const { projectId } = await params;
  const view = await getWorkbenchProject(projectId);
  if (!view) notFound();
  const stage =
    view.stages.find((candidate) => candidate.status !== "skipped" && stageCapabilities(candidate.key).includes("mock_jury")) ??
    view.stages.find((candidate) => stageCapabilities(candidate.key).includes("mock_jury"));
  if (!stage) redirect(view.project.href);
  redirect(`${view.project.href}?stage=${encodeURIComponent(stage.key)}&assistant=mock_jury`);
}
