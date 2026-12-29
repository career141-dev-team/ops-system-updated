"use client";

import { SignOutButton } from "@clerk/nextjs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";

import { setTheme, signOutAction, toggleChat } from "@/app/actions";
import Icon from "@/app/Icon";
import { NAV, isHere } from "@/lib/nav";

/**
 * The profile and what is behind it (16 Nov, the owner's screenshot): a card under the avatar,
 * with the page - and the bar - blurred behind it.
 *
 * The same items in the same order as the old panel, then who is signed in, Dark mode and Sign out.
 * Every control is a form posting a server action, so it works before the page has loaded.
 *
 * The veil and the card are drawn into <body>: the bar has a transform on it, which would make
 * a `fixed` child cover the bar and nothing else. Esc is handled by Keys (`data-close`).
 */
export default function ProfileMenu({
  may,
  phone = false,
  who,
  dark,
  chatOpen,
  clerkEnabled = false,
}: {
  may: Record<string, boolean>;
  /** The phone's avatar (PH1): a 36px circle, and the card carries the eight pages the bar does not. */
  phone?: boolean;
  who: { name: string; role: string };
  dark: boolean;
  chatOpen: boolean;
  clerkEnabled?: boolean;
}) {
  const path = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  // The theme changes in place, so the card stays open: the page is told at once, the cookie follows.
  const [isDark, setIsDark] = useState(dark);
  const [, save] = useTransition();
  useEffect(() => setIsDark(dark), [dark]);
  const flip = () => {
    const next = isDark ? "light" : "dark";
    setIsDark(!isDark);
    document.documentElement.dataset.theme = next;
    save(() => setTheme(next));
  };
  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [path]);

  const initials = who.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
  const item = "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[14px] text-ink-soft hover:bg-sunk hover:text-ink aria-[current=page]:text-brand";
  const rule = "mx-3 my-1 border-t border-rule";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        title={who.name + " · " + who.role}
        className={"flex shrink-0 cursor-pointer items-center text-left " + (phone ? "" : "gap-2.5 pl-1 pr-1.5")}
      >
        <span className={"t-label flex items-center justify-center rounded-full bg-ink text-ink-inverse " + (phone ? "size-9" : "size-8 text-[12px] font-semibold")}>{initials}</span>
        <span className={"flex-col " + (phone ? "hidden" : "hidden xl:flex")}>
          <span className="max-w-[130px] truncate text-[12.5px] font-medium leading-4 text-ink">{who.name}</span>
          <span className="max-w-[130px] truncate text-[10.5px] font-medium leading-[15px] tracking-[0.2px] text-ink-3">{who.role}</span>
        </span>
        {!phone && <Icon name="chevron-down" size={14} className="ml-0.5 hidden text-ink-3 xl:block" />}
      </button>

      {open &&
        mounted &&
        createPortal(
          <>
            <button type="button" data-close onClick={() => setOpen(false)} aria-label="Close the menu" className="fixed inset-0 z-[60] cursor-default bg-veil backdrop-blur-[4px]" />
            <div role="menu" className="fixed right-4 top-[72px] md:right-10 md:top-[108px] z-[70] flex max-h-[calc(100dvh-124px)] w-[300px] flex-col gap-0.5 overflow-y-auto rounded-[24px] bg-surface p-2 shadow-float">
              {/* The name and role open the profile (Figma 283:3530). */}
              <Link href="/account" aria-label="Open your profile" className="rounded-lg px-3 pb-2 pt-2 hover:bg-sunk">
                <p className="text-[16px] font-medium leading-[26px] text-ink">{who.name}</p>
                <p className="text-[14px] leading-[21px] text-ink-faint">{who.role}</p>
              </Link>
              <Link href="/account" aria-current={isHere(path, "/account") ? "page" : undefined} className={item}>
                <span className="flex-1">Account &amp; help</span>
              </Link>
              <Link href="/notifications" aria-current={isHere(path, "/notifications") ? "page" : undefined} className={item}>
                <span className="flex-1">Notifications</span>
              </Link>
              {/* Pages with no bar entry of their own: reachable from here so none is a dead end (v6, 19 Nov). */}
              {[
                { href: "/work", what: "Work" },
                { href: "/candidates", what: "Candidates" },
                ...(may["report.read"] ? [{ href: "/reports", what: "Reports" }] : []),
              ].map((page) => (
                <Link key={page.href} href={page.href} aria-current={isHere(path, page.href) ? "page" : undefined} className={item}>
                  {page.what}
                </Link>
              ))}
              {phone &&
                NAV[0].pages
                  .filter((page) => !page.needs || may[page.needs])
                  .map((page) => (
                    <Link key={page.href} href={page.href} aria-current={isHere(path, page.href) ? "page" : undefined} className={item}>
                      {page.what}
                    </Link>
                  ))}
              {/* AURA's column, open or shut (docs/31). */}
              <Link href="/chat" aria-current={isHere(path, "/chat") ? "page" : undefined} className={item + " lg:hidden"}>
                Open AURA
              </Link>
              <form action={toggleChat} className="max-lg:hidden">
                <input type="hidden" name="back" value={path} />
                <button aria-pressed={chatOpen} className={item}>
                  {chatOpen ? "Close AURA" : "Open AURA"}
                </button>
              </form>

              <div className={rule} />
              {/* Only who is signed in (2 Dec): a role is never switched from here, so no other role is offered. */}
              <p className="px-3 py-1 text-[14px] leading-[21px] text-ink-faint">
                Signed in as, <span className="text-ink">{who.role}</span>
              </p>

              <div className={rule} />
              <button type="button" onClick={flip} aria-pressed={isDark} className={item}>
                <span className="flex-1">Dark mode</span>
                <span className="text-ink-faint">{isDark ? "On" : "Off"}</span>
              </button>
              {clerkEnabled ? (
                <SignOutButton redirectUrl="/sign-in">
                  <button type="button" className={item}>Sign out</button>
                </SignOutButton>
              ) : (
                <form action={signOutAction}>
                  <button className={item}>Sign out</button>
                </form>
              )}
              <p className="mx-3 mt-1 border-t border-rule pt-2 text-[12px] text-ink-faint">Test data only</p>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
