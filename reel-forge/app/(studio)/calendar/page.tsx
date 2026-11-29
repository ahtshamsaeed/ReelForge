import { CalendarBoard } from "@/components/calendar-board";
import { PageHeader } from "@/components/ui";

export default function CalendarPage() {
  return <>
    <PageHeader eyebrow="MAKE ROOM FOR WHAT MATTERS" title="Publishing & Content Calendar" subtitle="A clear plan for the stories you want to tell." number="06 / 07" />
    <CalendarBoard />
  </>;
}
