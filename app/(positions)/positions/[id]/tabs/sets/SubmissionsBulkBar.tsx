"use client";

import { useEffect, useState } from "react";

import {
  bulkAssignToSetAction,
  bulkMoveCandidatesToPositionAction,
  bulkRemoveCandidatesAction,
} from "@/app/actions/setWorkflow";
import Icon from "@/app/Icon";
import { pillBrand, pillSecondary } from "@/app/ui/figma";

export interface BulkSetOption {
  id: string;
  setNumber: number;
  count: number;
}

export interface BulkTargetPosition {
  id: string;
  label: string;
  sameClient: boolean;
}

/**
 * Interactive multi-select bulk actions bar for the unified Sets & CV Submissions table (1 Jan 2027).
 *
 * Syncs with row checkboxes (`input[data-sub-pick]`) inside `containerId` so server-rendered row forms
 * (remarks, External Shortlist toggle) never nest inside a parent form.
 */
export default function SubmissionsBulkBar({
  containerId,
  positionId,
  back,
  openSets,
  nextSetNumber,
  otherPositions,
  consolidatedBaseHref,
}: {
  containerId: string;
  positionId: string;
  back: string;
  openSets: BulkSetOption[];
  nextSetNumber: number;
  otherPositions: BulkTargetPosition[];
  consolidatedBaseHref: string;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [showMove, setShowMove] = useState(false);
  const [showDelete, setShowDelete] = useState(false);

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root) return;

    const readChecked = () => {
      const boxes = Array.from(root.querySelectorAll<HTMLInputElement>("input[data-sub-pick]"));
      const ids = boxes.filter((b) => b.checked).map((b) => b.value);
      setSelected(ids);
      const selectAll = root.querySelector<HTMLInputElement>("input[data-sub-pick-all]");
      if (selectAll) {
        selectAll.checked = boxes.length > 0 && ids.length === boxes.length;
        selectAll.indeterminate = ids.length > 0 && ids.length < boxes.length;
      }
    };

    const onChange = (e: Event) => {
      const target = e.target as HTMLInputElement | null;
      if (!target) return;
      if (target.matches("input[data-sub-pick-all]")) {
        const boxes = Array.from(root.querySelectorAll<HTMLInputElement>("input[data-sub-pick]"));
        for (const box of boxes) box.checked = target.checked;
        readChecked();
      } else if (target.matches("input[data-sub-pick]")) {
        readChecked();
      }
    };

    root.addEventListener("change", onChange);
    readChecked();
    return () => root.removeEventListener("change", onChange);
  }, [containerId]);

  const clearAll = () => {
    const root = document.getElementById(containerId);
    if (root) {
      root.querySelectorAll<HTMLInputElement>("input[data-sub-pick], input[data-sub-pick-all]").forEach((b) => {
        b.checked = false;
        b.indeterminate = false;
      });
    }
    setSelected([]);
    setShowMove(false);
    setShowDelete(false);
  };

  if (selected.length === 0) return null;

  const sameClientJobs = otherPositions.filter((p) => p.sameClient);
  const otherClientJobs = otherPositions.filter((p) => !p.sameClient);
  const consolidatedHref =
    consolidatedBaseHref +
    "&" +
    selected.map((id) => "pick=" + encodeURIComponent(id)).join("&");

  return (
    <div className="flex flex-col gap-3 rounded-[18px] border border-brand/25 bg-bg-brand/60 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="t-body-m inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1 text-[12px] text-white">
          {selected.length} selected
        </span>

        {/* 1. Put into a set */}
        <form action={bulkAssignToSetAction} className="flex flex-wrap items-center gap-1.5">
          <input type="hidden" name="positionId" value={positionId} />
          <input type="hidden" name="back" value={back} />
          {selected.map((id) => (
            <input key={id} type="hidden" name="pick" value={id} />
          ))}
          <select
            name="targetSet"
            defaultValue="new"
            aria-label="Target set"
            className="t-small h-8 rounded-full border border-rule bg-surface px-3 text-ink outline-none"
          >
            <option value="new">New Set (Set {nextSetNumber})</option>
            {openSets.map((s) => (
              <option key={s.id} value={s.id}>
                Set {s.setNumber} ({s.count})
              </option>
            ))}
          </select>
          <button type="submit" className={pillBrand + " !px-3.5 !py-1.5 !text-[12px]"}>
            Put into set
          </button>
        </form>

        {/* 2. Move to another job */}
        {otherPositions.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setShowMove((v) => !v);
              setShowDelete(false);
            }}
            className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}
          >
            <Icon name="briefcase" size={13} /> Move to another job
          </button>
        )}

        {/* 3. Share Consolidated Mail */}
        <a href={consolidatedHref} className={pillSecondary + " !px-3.5 !py-1.5 !text-[12px]"}>
          <Icon name="mail" size={13} /> Share Consolidated Mail
        </a>

        {/* 4. Delete / Remove */}
        <button
          type="button"
          onClick={() => {
            setShowDelete((v) => !v);
            setShowMove(false);
          }}
          className="t-small inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-danger/30 bg-surface px-3.5 py-1.5 font-medium text-danger hover:bg-danger-soft"
        >
          <Icon name="trash" size={13} /> Delete
        </button>

        <button
          type="button"
          onClick={clearAll}
          className="t-small ml-auto cursor-pointer text-ink-3 hover:text-ink hover:underline"
        >
          Clear
        </button>
      </div>

      {showMove && (
        <form action={bulkMoveCandidatesToPositionAction} className="flex flex-wrap items-center gap-2 border-t border-rule pt-2.5">
          <input type="hidden" name="positionId" value={positionId} />
          <input type="hidden" name="back" value={back} />
          {selected.map((id) => (
            <input key={id} type="hidden" name="pick" value={id} />
          ))}
          <select
            name="targetPositionId"
            required
            defaultValue=""
            aria-label="Target job"
            className="t-small h-9 min-w-[260px] flex-1 rounded-full border border-rule bg-surface px-3.5 text-ink outline-none"
          >
            <option value="" disabled>
              Pick target job / position…
            </option>
            {sameClientJobs.length > 0 && (
              <optgroup label="Same client">
                {sameClientJobs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
            {otherClientJobs.length > 0 && (
              <optgroup label="Other clients">
                {otherClientJobs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button type="submit" className={pillBrand + " !px-4 !py-1.5 !text-[12px]"}>
            Move {selected.length} {selected.length === 1 ? "candidate" : "candidates"}
          </button>
        </form>
      )}

      {showDelete && (
        <form action={bulkRemoveCandidatesAction} className="flex flex-wrap items-center gap-2 border-t border-rule pt-2.5">
          <input type="hidden" name="positionId" value={positionId} />
          <input type="hidden" name="back" value={back} />
          {selected.map((id) => (
            <input key={id} type="hidden" name="pick" value={id} />
          ))}
          <input
            name="reason"
            required
            minLength={3}
            placeholder="Reason for removing (e.g. duplicate, not a fit)"
            aria-label="Reason for removing selected candidates"
            className="t-small h-9 min-w-[260px] flex-1 rounded-full border border-rule bg-surface px-3.5 text-ink outline-none"
          />
          <button
            type="submit"
            className="t-small inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-danger px-4 py-1.5 font-medium text-white hover:brightness-95"
          >
            Confirm delete ({selected.length})
          </button>
        </form>
      )}
    </div>
  );
}
