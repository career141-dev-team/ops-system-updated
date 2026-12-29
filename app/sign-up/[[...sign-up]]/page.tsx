import Image from "next/image";
import { brandAsset } from "@/lib/brandAssets";
import { SignOutButton, SignUp } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { clerkSessionState, clerkSignInConfigured } from "@/lib/session";

const buttonClass =
  "inline-flex items-center gap-1.5 rounded-full bg-brand px-5 py-[11px] text-[14px] font-medium text-ink-inverse transition-transform active:scale-[0.98]";

/**
 * Clerk invitation acceptance & sign-up route (`/sign-up`).
 *
 * Clerk invitation emails carry `?__clerk_ticket=...` and redirect here so invited
 * Ops staff complete account creation on our own site (never Clerk's developer portal)
 * and land directly in Ops (`/`). Uninvited sign-ups are still blocked by `opsMembers`.
 */
export default async function SignUpPage() {
  if (!clerkSignInConfigured()) redirect("/sign-in");

  const state = await clerkSessionState();
  if (state.signedIn && state.member) {
    redirect("/");
  }

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-col gap-[24px] rounded-[28px] border border-card-line bg-surface px-5 py-[42px] shadow-card md:px-[44px]">
      <div>
        <Image unoptimized src={brandAsset("career141-lockup.png")} alt="Career 141" width={180} height={58} className="mx-auto mb-[18px]" />
          <h1 className="text-center text-[24px] font-light leading-[36px] text-ink">Join Career 141 Ops</h1>
        <p className="mt-1 text-[13.5px] text-ink-soft">
          Finish setting up your invited Career 141 account to enter Ops.
        </p>
      </div>

      {state.problem && (
        <div className="flex flex-col gap-3 rounded-[18px] border border-danger bg-bg-danger p-4 text-[13px] text-danger">
          <p>{state.problem}</p>
          {state.signedIn && (
            <div>
              <SignOutButton redirectUrl="/sign-in">
                <button type="button" className={buttonClass}>
                  Sign out and try another account
                </button>
              </SignOutButton>
            </div>
          )}
        </div>
      )}

      {!state.signedIn && (
        <Suspense fallback={<p className="text-[13.5px] text-ink-soft">Loading invitation...</p>}>
          <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/" />
        </Suspense>
      )}
    </div>
  );
}
