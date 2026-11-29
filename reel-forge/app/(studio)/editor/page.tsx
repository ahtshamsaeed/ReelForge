import { EditorWorkbench } from "@/components/editor-workbench";
import { PageHeader } from "@/components/ui";

export default function EditorPage() {
  return <>
    <PageHeader eyebrow="THE FINAL TOUCHES" title="Video Editor & Preview" subtitle="A closer look before your story goes out into the world." number="05 / 07" />
    <EditorWorkbench />
  </>;
}
