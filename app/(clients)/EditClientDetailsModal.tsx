import Link from "next/link";

import { updateClientDetailsAction } from "@/app/actions";
import PopupBox from "@/app/ui/PopupBox";
import { SubmitButton } from "@/app/ui/SubmitButton";
import { panelInput, pillPrimary, pillSecondary } from "@/app/ui/figma";
import { CLIENT_CARD_COLORS, clientColorFor } from "@/lib/clientColors";
import { ClientLogo } from "./parts";

export default function EditClientDetailsModal({
  client,
  tile,
  tone = "neutral",
  closeHref,
  back,
  msg,
}: {
  client: {
    id: string;
    name: string;
    logoFileId?: string | null;
    cardColor?: string | null;
    industry?: string;
    countries?: string[];
    clientType?: "local" | "international";
  };
  tile: string;
  tone?: string;
  closeHref: string;
  back: string;
  msg?: string;
}) {
  return (
    <PopupBox title="Change client details" sub={client.name} closeHref={closeHref}>
      {msg && (
        <p role="status" className="t-small rounded-[14px] bg-warn-soft px-4 py-3 text-ink">
          {msg}
        </p>
      )}
      <form action={updateClientDetailsAction} className="flex flex-col gap-4">
        <input type="hidden" name="clientId" value={client.id} />
        <input type="hidden" name="back" value={back} />

        {/* Logo preview & upload */}
        <div className="flex flex-col gap-2.5 rounded-[16px] border border-rule bg-sunk/60 p-4">
          <div className="flex items-center gap-3.5">
            <ClientLogo name={client.name} tile={tile} tone={tone} logoFileId={client.logoFileId} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="t-body-m text-ink">Company logo</p>
              <p className="t-small text-ink-3">
                PNG, JPG or WebP (max 2 MB). Replaces the 2-letter icon on the Clients tab.
              </p>
            </div>
          </div>
          <input
            type="file"
            name="logo"
            accept="image/png,image/jpeg,image/webp"
            className="t-small block w-full cursor-pointer rounded-[12px] border border-rule bg-surface px-3 py-2 text-ink file:mr-3 file:cursor-pointer file:rounded-full file:border-0 file:bg-sunk file:px-3 file:py-1 file:text-[12px] file:font-medium file:text-ink hover:file:bg-rule"
          />
          {client.logoFileId && (
            <label className="t-small flex w-fit cursor-pointer items-center gap-2 text-ink-2">
              <input type="checkbox" name="removeLogo" value="1" className="rounded border-rule" />
              <span>Remove current logo (revert to {tile} icon)</span>
            </label>
          )}
        </div>

        {/* Basic client details */}
        <label className="flex flex-col gap-1">
          <span className="t-small text-ink-3">Client name</span>
          <input name="name" defaultValue={client.name} required className={panelInput} />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Client type</span>
            <select name="clientType" defaultValue={client.clientType ?? ""} className={panelInput}>
              <option value="">Not set</option>
              <option value="local">Local</option>
              <option value="international">International</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Industry</span>
            <input name="industry" defaultValue={client.industry ?? ""} placeholder="e.g. Hospitality, Logistics" className={panelInput} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Countries (comma-separated)</span>
            <input name="countries" defaultValue={(client.countries ?? []).join(", ")} placeholder="e.g. Sri Lanka, UAE" className={panelInput} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="t-small text-ink-3">Card color (light pastel)</span>
            <select name="cardColor" defaultValue={client.cardColor ?? ""} className={panelInput}>
              <option value="">Auto ({clientColorFor(client.name).label})</option>
              {CLIENT_CARD_COLORS.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <Link href={closeHref} scroll={false} replace className={pillSecondary}>
            Cancel
          </Link>
          <SubmitButton id="save-client-details" className={pillPrimary}>Save details</SubmitButton>
        </div>
      </form>
    </PopupBox>
  );
}
