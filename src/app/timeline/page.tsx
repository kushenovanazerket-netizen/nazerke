import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { StagePlaceholder } from "@/components/StagePlaceholder";

export const dynamic = "force-dynamic";

export default async function Page() {
  const project = await getCurrentProject();
  return (
    <>
      <PageHeader title="Таймлайн" subtitle={project?.name} />
      {project ? <StagePlaceholder stage={3}>Полоса сцен пропорционально длительности, общий хронометраж и проверка хука.</StagePlaceholder> : <NoProject />}
    </>
  );
}
