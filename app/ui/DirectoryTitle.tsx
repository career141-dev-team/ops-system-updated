import Link from "next/link";
import { PageTitle, pillPrimary } from "@/app/ui/figma";

export default function DirectoryTitle({ active, count, query = "" }: {
  active: "search" | "candidates" | "notifications";
  count: number;
  query?: string;
}) {
  const suffix = query ? "?q=" + encodeURIComponent(query) : "";
  const tabs = [
    { key: "search", label: "Search Results", href: "/find" + suffix },
    { key: "candidates", label: "All Candidates", href: "/candidates" + suffix },
    { key: "notifications", label: "Notifications", href: "/notifications" },
  ];
  return (
    <PageTitle
      title="Global Search & Candidate Directory"
      sub="Find clients, positions and candidates or review your notifications."
      active={active}
      tabs={tabs.map(tab => tab.key === active ? { ...tab, count } : tab)}
      right={<Link href="/candidates/add" className={pillPrimary}>+ Add Candidate</Link>}
    />
  );
}
