import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { StagePlaceholder } from "@/components/StagePlaceholder";

export const dynamic = "force-dynamic";

export default async function Page() {
  const project = await getCurrentProject();
  return (
    <>
      <PageHeader title="Очередь" subtitle={project?.name} />
      {project ? <StagePlaceholder stage={4}>Озвучка ElevenLabs и картинки fal.ai со статусами, повтором и прогрессом.</StagePlaceholder> : <NoProject />}
    </>
  );
}
