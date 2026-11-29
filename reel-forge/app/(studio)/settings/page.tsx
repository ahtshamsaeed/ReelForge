import { SettingsAnalytics, SettingsTabs } from "@/components/settings-analytics";
import { AutomationSetup } from "@/components/automation-setup";
import { PageHeader } from "@/components/ui";

export default function SettingsPage() {
  return <>
    <PageHeader eyebrow="THE BIG PICTURE, AND YOUR WORKFLOW" title="Settings & Analytics" subtitle="Manage local preferences and review data when integrations are connected." number="07 / 07" />
    <SettingsTabs />
    <div style={{ marginTop: 13, display: "grid", gap: 13 }}>
      <AutomationSetup />
      <SettingsAnalytics />
    </div>
  </>;
}
