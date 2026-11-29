import { clientIn, clientSetIn, numberOf, placementIn, positionIn, templateFor } from "@/data/desk";
import type { OpsDatabase, OpsInvoice } from "@/data/types";
import { colomboDateInWords } from "@/lib/calendar";
import { feeInWords, feeMonthsFor, invoiceLines, money } from "@/lib/money";

/** The invoice's cover email. The send popup previews it and `sendInvoice` drafts it, so they cannot differ. */
export function invoiceCoverEmail(db: OpsDatabase, row: OpsInvoice, opsPerson: string): { subject: string; body: string } {
  const placement = row.placementId ? placementIn(db, row.placementId) : null;
  const client = row.clientId ? clientIn(db, row.clientId) : null;
  const lines = invoiceLines({
    number: row.number,
    // A surcharge and a credit note have no placement: what they are about is
    // written on the invoice itself.
    candidateName: placement?.candidateName ?? row.about ?? "",
    positionTitle: positionIn(db, placement?.positionId ?? "")?.title ?? "",
    clientName: client?.billingName || client?.name || "",
    feeWords: feeInWords({ feeMonths: placement ? feeMonthsFor(placement) : 1, feeBasis: placement?.feeBasis ?? "gross" }),
    monthlySalary: placement?.monthlySalary ?? 0,
    amount: row.amount,
    lateCharge: row.lateCharge,
    payments: row.payments,
    joinedAt: placement?.joinedAt ?? null,
    dueAt: row.dueAt,
    currency: row.currency,
  });

  const wording = templateFor(
    db,
    row.kind === "surcharge" ? "invoice.surcharge" : row.kind === "credit_note" ? "invoice.credit_note" : "invoice.cover",
  );
  const set = row.setId ? clientSetIn(db, row.setId) : null;
  const fill = (text: string) =>
    text
      .replace(/\{\{client\}\}/g, client?.name ?? "")
      .replace(/\{\{contact\}\}/g, "all")
      .replace(/\{\{candidate\}\}/g, placement?.candidateName ?? "")
      .replace(/\{\{invoiceNumber\}\}/g, row.number)
      .replace(/\{\{invoice\}\}/g, lines)
      .replace(/\{\{dueDate\}\}/g, row.dueAt ? colomboDateInWords(row.dueAt) : (placement?.paymentDays ?? numberOf(db, "invoice.dueDays", 30)) + " days from the first working day")
      .replace(/\{\{surchargePct\}\}/g, String(numberOf(db, "hire.surchargePct", 50)))
      .replace(/\{\{amount\}\}/g, money(row.amount, row.currency))
      .replace(/\{\{why\}\}/g, row.reason ?? "")
      .replace(/\{\{sentDate\}\}/g, set ? (set.sentAt ? colomboDateInWords(set.sentAt) : "the day we sent it") : "")
      .replace(/\{\{opsPerson\}\}/g, opsPerson);

  return {
    subject: fill(wording?.subject ?? "{{client}} - invoice {{invoiceNumber}}"),
    body: fill(wording?.body ?? "Dear {{contact}},\n\n{{invoice}}"),
  };
}
