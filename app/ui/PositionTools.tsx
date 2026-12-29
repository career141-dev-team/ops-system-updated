import { PageTitle } from "@/app/ui/figma";

const tools = [
  { key: "pulse", label: "Talent Pulse", href: "/talent-pulse" },
  { key: "sets", label: "CV Sets", href: "/sets" },
  { key: "holds", label: "Holds", href: "/holds" },
  { key: "adverts", label: "Job Adverts", href: "/adverts" },
];

export default function PositionTools({ active }: { active: string }) {
  return (
    <PageTitle
      title="Talent Pulse, Holds & Job Adverts"
      sub="Review TA delivery, CV sets across roles, holds and paid adverts."
      active={active}
      tabs={tools}
    />
  );
}
