import { redirect } from "next/navigation";

/** next.config.ts sends /guarantees to the Accounts tracker before this is reached. */
export default function Page() {
  redirect("/positions");
}
