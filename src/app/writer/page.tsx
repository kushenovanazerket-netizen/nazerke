import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { StagePlaceholder } from "@/components/StagePlaceholder";

export const dynamic = "force-dynamic";

export default async function Page() {
  const project = await getCurrentProject();
  return (
    <>
      <PageHeader title="AI-сценарист" subtitle={project?.name} />
      {project ? <StagePlaceholder stage={2}>Чат с Claude: сценарий в JSON (хук, сцены, визуальные промпты) и разбор референса.</StagePlaceholder> : <NoProject />}
    </>
  );
}
