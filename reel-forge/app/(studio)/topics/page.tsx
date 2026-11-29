import { TopicWorkbench } from "@/components/topic-workbench";
import { PageHeader } from "@/components/ui";

export default function TopicsPage() {
  return <>
    <PageHeader eyebrow="IDEAS THAT STOP THE SCROLL" title="AI Topic Generator" subtitle="Find the story your audience wants to hear next." number="03 / 07" />
    <TopicWorkbench />
  </>;
}
