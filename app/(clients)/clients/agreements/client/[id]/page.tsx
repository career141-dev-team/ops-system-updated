import { redirect } from "next/navigation";

/** The address of a client's agreement popup. Opened by itself (a reload, a pasted link) it is the client's tab. */
export default async function ClientAgreementAddress({ params }: { params: Promise<{ id: string }> }) {
  redirect("/clients/" + (await params).id + "?view=agreement");
}
