import { getCurrentProject } from "@/lib/current-project";
import { PageHeader } from "@/components/PageHeader";
import { NoProject } from "@/components/NoProject";
import { DesignView } from "@/components/design/DesignView";
import { parseDesign } from "@/lib/design";

export const dynamic = "force-dynamic";

export default async function DesignPage() {
  const project = await getCurrentProject();
  if (!project) {
    return (
      <>
        <PageHeader title="Оформление" />
        <NoProject />
      </>
    );
  }
  return (
    <>
      <PageHeader title="Оформление" subtitle={`${project.name} · названия, описание, теги, превью и экспорт`} />
      <div className="p-8">
        <DesignView
          variants={parseDesign(project.designJson)}
          sceneCount={project._count.scenes}
          hasKey={Boolean(process.env.ANTHROPIC_API_KEY?.trim())}
        />
      </div>
    </>
  );
}
