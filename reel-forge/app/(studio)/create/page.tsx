import { Suspense } from "react";
import { CreateWorkflow } from "@/components/create-workflow";
import { PageHeader } from "@/components/ui";

type CreatePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function CreatePage({ searchParams }: CreatePageProps) {
  return <>
    <PageHeader eyebrow="FROM A SPARK TO A STORY" title="Reel Creation Studio" subtitle="Shape an idea into a short-form video, one creative choice at a time." number="04 / 07" />
    <Suspense fallback={<div className="card creation-loading" role="status">Preparing your reel workspace…</div>}>
      <CreateWorkflowFromParams searchParams={searchParams} />
    </Suspense>
  </>;
}

async function CreateWorkflowFromParams({ searchParams }: CreatePageProps) {
  const params = await searchParams;
  const topic = typeof params.topic === "string" ? params.topic : "";
  const platform = typeof params.platform === "string" ? params.platform : "";
  const scriptId = typeof params.scriptId === "string" ? params.scriptId : undefined;

  return <CreateWorkflow initialTopic={topic} initialPlatform={platform} initialScriptId={scriptId} />;
}
