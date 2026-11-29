import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { StagePlaceholder } from "@/components/StagePlaceholder";

export const dynamic = "force-dynamic";

export default async function Page() {
  const project = await getCurrentProject();
  return (
    <>
      <PageHeader title="Сцены" subtitle={project?.name} />
      {project ? <StagePlaceholder stage={3}>Редактирование текста, промпта и длительности сцен, перетаскивание порядка.</StagePlaceholder> : <NoProject />}
    </>
  );
}
