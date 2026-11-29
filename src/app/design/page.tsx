import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { StagePlaceholder } from "@/components/StagePlaceholder";

export const dynamic = "force-dynamic";

export default async function Page() {
  const project = await getCurrentProject();
  return (
    <>
      <PageHeader title="Оформление" subtitle={project?.name} />
      {project ? <StagePlaceholder stage={6}>Варианты названия, описание, теги, промпт превью и экспорт сценария в .txt.</StagePlaceholder> : <NoProject />}
    </>
  );
}
