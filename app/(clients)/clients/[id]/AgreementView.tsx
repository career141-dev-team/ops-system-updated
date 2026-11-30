import Link from "next/link";
import type { ReactNode } from "react";

import Icon from "@/app/Icon";
import { StatusChip, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { termRows } from "@/lib/agreementView";
import { STATE_MEANINGS as ESA_STATES, type EsaState } from "@/lib/esa";
import type { OpsEsa } from "@/data/types";
import type { AgreementEmail } from "@/lib/agreementEmail";
import AgreementEmailForm from "./AgreementEmailForm";

const initials = (name: string) => {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return ((w[0]?.[0] ?? "") + (w.length > 1 ? (w[w.length - 1][0] ?? "") : "")).toUpperCase() || "—";
};

/**
 * The Agreement view of a client (Figma 219:302). One third: the terms, the template, who it goes to, and the two
 * popups, View agreement and Edit. Two thirds: the email we send with it, edited in place (29 Nov, owner). The send
 * is in `AgreementStep` below. Every value is this client's own.
 */
export default function AgreementView(p: {
  company: string;
  esa: OpsEsa;
  contact: { name: string; title: string } | null;
  /** The email that goes (or went) with the agreement, and what to call it. */
  email: AgreementEmail;
  /** May this person change the email, and where a save comes back to. */
  mayEdit: boolean;
  back: string;
  /** Swaps the latest email for the template and back; null while the cover itself is being edited. */
  templateLink: { href: string; label: string } | null;
  /** The agreement file we hold, attached to a new draft. */
  fileId?: string;
  callLine: string | null;
  fileName: string;
  /** Opens the details popup; null for someone who may not change them. */
  editHref: string | null;
  /** Opens the whole document as a popup. */
  viewHref: string;
  /** The email and its heading stand without the grey box round them. */
  bareEmail?: boolean;
  children?: ReactNode;
}) {
  const f = p.esa.fields;
  const contactName = f.signatoryName || p.contact?.name || "";
  const contactTitle = f.signatoryTitle || p.contact?.title || "";
  const state = ESA_STATES[p.esa.state as EsaState]?.split(".")[0] ?? p.esa.state;
  const tone = p.esa.state === "signed" || p.esa.state === "countersigned" ? "brand" : p.esa.state === "negotiating" || p.esa.state === "declined" || p.esa.state === "expired" ? "warn" : "neutral";
  const company = f.companyName || p.company;
  const card = "rounded-[18px] border border-rule-strong bg-surface shadow-[0_0_10px_rgb(15_23_31/0.1),0_2px_8px_rgb(15_23_31/0.07)]";
  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-5 pg-lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <aside className="flex flex-col gap-6 rounded-[24px] bg-sunk p-5">
          <div className="flex flex-col gap-1.5">
            <p className="t-micro text-ink-3">AGREEMENT</p>
            <h2 className="text-[24px] font-medium leading-[32px] text-ink [overflow-wrap:anywhere]">{p.company}</h2>
            <p className="t-body flex flex-wrap items-center gap-2 text-ink-2">
              Version {p.esa.version}
              <StatusChip label={state} tone={tone} />
            </p>
            {p.callLine && <p className="t-small text-ink-3">{p.callLine}</p>}
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={p.viewHref} scroll={false} className={pillSecondary + " !gap-2"}>
              <Icon name="file" size={16} />
              View agreement
            </Link>
            {p.editHref && (
              <Link href={p.editHref} scroll={false} className={pillPrimary + " !gap-2"}>
                <Icon name="pen" size={16} />
                Edit
              </Link>
            )}
          </div>
          <div className="flex flex-col gap-2.5">
            <p className="t-micro text-ink-3">THE TERMS</p>
            <div className="flex flex-col rounded-[16px] bg-surface">
              {termRows(f).map((r) => (
                <div key={r.label} className="flex items-center gap-3 border-t border-rule px-3.5 py-3 first:border-t-0">
                  <span className="t-body w-[76px] shrink-0 text-ink-3">{r.label}</span>
                  <span className="t-body-m whitespace-nowrap text-[16px] text-ink">{r.value}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <p className="t-micro text-ink-3">TEMPLATE</p>
            <p className="t-body-m flex items-center gap-2 text-[17px] text-ink">
              <Icon name="file" size={18} />
              Standard agreement, v{p.esa.version}
            </p>
          </div>
          {contactName && (
            <div className="flex flex-col gap-2.5">
              <p className="t-micro text-ink-3">TO</p>
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warn-soft t-label text-warn">{initials(contactName)}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="t-body-m text-[17px] text-ink">{contactName}</span>
                  <span className="t-small truncate text-ink-3">{[contactTitle, company].filter(Boolean).join(", ")}</span>
                </span>
              </div>
            </div>
          )}
        </aside>

        <div className={"flex min-w-0 flex-col gap-4" + (p.bareEmail ? "" : " rounded-[24px] bg-sunk p-5")}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="t-micro text-ink-3">{p.email.heading.toUpperCase()}</p>
            {p.templateLink && (
              <Link href={p.templateLink.href} scroll={false} className="t-body text-info underline">
                {p.templateLink.label}
              </Link>
            )}
          </div>
          <article className={card + " flex flex-col"}>
            <AgreementEmailForm key={p.email.subject + p.email.body} esaId={p.esa.id} email={p.email} mayEdit={p.mayEdit} back={p.back} fileId={p.fileId} />
            <div className="border-t border-rule px-6 py-4">
              <Link href={p.viewHref} scroll={false} className="t-small inline-flex max-w-full items-center gap-2 rounded-[10px] border border-rule bg-sunk px-3.5 py-2 text-ink hover:bg-surface">
                <Icon name="file" size={16} className="text-danger" />
                <span className="truncate">{p.fileName}</span>
              </Link>
            </div>
          </article>
        </div>
      </div>
      {p.children}
    </div>
  );
}
