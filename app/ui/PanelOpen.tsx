"use client";

import gsap from "gsap";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { DUR, EASE_IN, EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/**
 * Turns the open <dialog> it sits in into a modal dialog, animates entrance/exit with GSAP
 * (slide-in + section stagger for 680px `.panel` drawers; scale-fade for 1600px `.send-modal`
 * overlays), and routes Escape / backdrop clicks to `closeHref`. Once something has been typed,
 * every way out asks first (2 Dec, the owner: a misclick on the live site threw whole forms away).
 */
export default function PanelOpen({ closeHref }: { closeHref: string }) {
  const router = useRouter();
  const mark = useRef<HTMLSpanElement>(null);
  /** The forms typed into and not yet sent. A ref, so it survives a change of `closeHref`. */
  const filled = useRef(new Set<Element>());

  useEffect(() => {
    const me = mark.current?.closest("dialog");
    if (!me) return;
    const before = document.activeElement as HTMLElement | null;
    const isSendModal = me.classList.contains("send-modal");
    const reduced = prefersReducedMotion();
    let closing = false;

    me.removeAttribute("open");
    me.showModal();

    const ctx = gsap.context(() => {
      if (reduced) return;
      if (isSendModal) {
        gsap.fromTo(
          me,
          { y: 14, scale: 0.97, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: DUR.base, ease: EASE_OUT, clearProps: "transform,opacity" },
        );
      } else {
        gsap.fromTo(
          me,
          { x: 40, opacity: 0 },
          { x: 0, opacity: 1, duration: DUR.panel, ease: EASE_OUT, clearProps: "transform,opacity" },
        );
        const sections = Array.from(me.querySelectorAll<HTMLElement>("section")).slice(0, 6);
        if (sections.length > 0) {
          gsap.fromTo(
            sections,
            { y: 8, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: DUR.base,
              stagger: DUR.stagger,
              delay: DUR.fast,
              ease: EASE_OUT,
              clearProps: "transform,opacity",
            },
          );
        }
      }
    }, me);

    // A link that names a field (`#plan-decision`) opens at that field.
    const named = location.hash ? document.getElementById(location.hash.slice(1)) : null;
    // Otherwise focus the first usable field, falling back to Close. A long popup marked `data-open-top` keeps its top in view.
    const field = named && me.contains(named) ? named : me.dataset.openTop ? null : me.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), textarea:not([disabled]), select:not([disabled])");
    (field ?? me.querySelector<HTMLElement>("a[aria-label=Close]"))?.focus();

    const forms = filled.current;
    const unsaved = () => [...forms].some((form) => form.isConnected);
    const mayLeave = () => {
      if (!unsaved()) return true;
      // Looked up inside this dialog: a popup within a popup repeats the title's id.
      const name = me.getAttribute("aria-label") ?? me.querySelector("#" + me.getAttribute("aria-labelledby"))?.textContent?.trim();
      const what = name ? `"${name}"` : "this form";
      if (!window.confirm(`You are still filling in ${what}. If you leave now, what you typed will be lost.\n\nOK to leave, Cancel to keep working.`)) return false;
      forms.clear();
      return true;
    };
    // A popup opened inside this one answers for its own fields and links.
    const mine = (el: Element) => el.closest("dialog") === me;

    const closeSmooth = () => {
      if (closing || !mayLeave()) return;
      closing = true;
      if (reduced) {
        router.replace(closeHref, { scroll: false });
        return;
      }
      gsap.to(me, {
        ...(isSendModal ? { y: 10, scale: 0.97, opacity: 0 } : { x: 28, opacity: 0 }),
        duration: DUR.fast,
        ease: EASE_IN,
        onComplete: () => router.replace(closeHref, { scroll: false }),
      });
    };

    const onCancel = (e: Event) => {
      e.preventDefault();
      closeSmooth();
    };
    // Caught here as well as on `cancel`: Chrome shuts a dialog on a second Escape whatever `cancel` says.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || !mine(e.target as Element)) return;
      e.preventDefault();
      closeSmooth();
    };
    // The drawer's padding and scrollbar also report the dialog as the target, and so does a text
    // selection let go outside: only a press and release both off the box count as "outside".
    const outside = (e: MouseEvent) => {
      const box = me.getBoundingClientRect();
      return e.target === me && (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom);
    };
    let pressedOutside = false;
    const onPress = (e: MouseEvent) => {
      pressedOutside = outside(e);
    };
    const onClick = (e: MouseEvent) => {
      if (pressedOutside && outside(e)) closeSmooth();
    };
    // The X, Cancel and any other link that leaves. In the capture phase, so a refusal stops <Link> too.
    const onLink = (e: MouseEvent) => {
      const link = (e.target as Element).closest("a[href]");
      if (!link || !mine(link) || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (link.matches("[target=_blank], [download], [href^='#'], [href^='mailto:'], [href^='tel:']")) return;
      if (mayLeave()) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onType = (e: Event) => {
      const el = e.target as HTMLInputElement;
      if (mine(el)) forms.add(el.form ?? el.closest("form") ?? el);
    };
    const onSubmit = (e: Event) => {
      forms.delete(e.target as Element);
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (unsaved()) e.preventDefault();
    };

    me.addEventListener("cancel", onCancel);
    me.addEventListener("keydown", onKey);
    me.addEventListener("mousedown", onPress);
    me.addEventListener("click", onClick);
    me.addEventListener("click", onLink, true);
    me.addEventListener("input", onType);
    me.addEventListener("submit", onSubmit);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      ctx.revert();
      me.removeEventListener("cancel", onCancel);
      me.removeEventListener("keydown", onKey);
      me.removeEventListener("mousedown", onPress);
      me.removeEventListener("click", onClick);
      me.removeEventListener("click", onLink, true);
      me.removeEventListener("input", onType);
      me.removeEventListener("submit", onSubmit);
      window.removeEventListener("beforeunload", onUnload);
      if (me.open) me.close();
      if (before?.isConnected) before.focus();
    };
  }, [closeHref, router]);

  return <span ref={mark} hidden />;
}
