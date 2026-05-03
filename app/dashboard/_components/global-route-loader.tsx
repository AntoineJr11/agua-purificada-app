"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const MIN_VISIBLE_TIME = 650;
const EXIT_DURATION = 260;

export default function GlobalRouteLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [visible, setVisible] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  const hideTimeoutRef = useRef<number | null>(null);
  const removeTimeoutRef = useRef<number | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const navigatingRef = useRef(false);
  const mountedRef = useRef(false);

  const routeKey = `${pathname}?${searchParams?.toString() ?? ""}`;

  function clearTimers() {
    if (hideTimeoutRef.current !== null) {
      window.clearTimeout(hideTimeoutRef.current);
      hideTimeoutRef.current = null;
    }

    if (removeTimeoutRef.current !== null) {
      window.clearTimeout(removeTimeoutRef.current);
      removeTimeoutRef.current = null;
    }
  }

  function showLoader() {
    clearTimers();
    setIsExiting(false);

    if (!navigatingRef.current) {
      navigatingRef.current = true;
      startedAtRef.current = Date.now();
      setVisible(true);
    }
  }

  function hideLoaderSafely() {
    if (!navigatingRef.current) return;

    const startedAt = startedAtRef.current ?? Date.now();
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(MIN_VISIBLE_TIME - elapsed, 0);

    clearTimers();

    hideTimeoutRef.current = window.setTimeout(() => {
      setIsExiting(true);

      removeTimeoutRef.current = window.setTimeout(() => {
        setVisible(false);
        setIsExiting(false);
        navigatingRef.current = false;
        startedAtRef.current = null;
        removeTimeoutRef.current = null;
      }, EXIT_DURATION);
    }, remaining);
  }

  useEffect(() => {
    mountedRef.current = true;

    function handleDocumentClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest("a") as HTMLAnchorElement | null;
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href) return;

      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        href.startsWith("#") ||
        href.startsWith("mailto:") ||
        href.startsWith("tel:")
      ) {
        return;
      }

      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }

      const url = new URL(anchor.href, window.location.origin);

      if (url.origin !== window.location.origin) return;

      const nextUrl = `${url.pathname}${url.search}`;
      const currentUrl = `${window.location.pathname}${window.location.search}`;

      if (nextUrl === currentUrl) return;

      showLoader();
    }

    function handlePopState() {
      showLoader();
    }

    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", handlePopState);

    return () => {
      mountedRef.current = false;
      clearTimers();
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  useEffect(() => {
    if (!mountedRef.current) return;
    hideLoaderSafely();
  }, [routeKey]);

  if (!visible) return null;

  return (
    <div
      className={`ac-hamster-overlay ${
        isExiting ? "ac-hamster-overlay--exit" : "ac-hamster-overlay--enter"
      }`}
    >
      <div className="ac-wheel-and-hamster" role="img" aria-label="Cargando">
        <div className="ac-wheel" />

        <div className="ac-hamster">
          <div className="ac-hamster__body">
            <div className="ac-hamster__head">
              <div className="ac-hamster__ear" />
              <div className="ac-hamster__eye" />
              <div className="ac-hamster__nose" />
            </div>

            <div className="ac-hamster__limb ac-hamster__limb--fr" />
            <div className="ac-hamster__limb ac-hamster__limb--fl" />
            <div className="ac-hamster__limb ac-hamster__limb--br" />
            <div className="ac-hamster__limb ac-hamster__limb--bl" />
            <div className="ac-hamster__tail" />
          </div>
        </div>

        <div className="ac-spoke" />
      </div>
    </div>
  );
}