import type { MouseEvent } from "react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { projectPath } from "@/lib/site";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

/** The project the address names: "/p/<id>", or "/#<id>" on links shared before projects had pages. */
function readAddress(): string {
  const { pathname, hash } = window.location;
  try {
    return decodeURIComponent(pathname.startsWith("/p/") ? pathname.slice(3) : hash.slice(1));
  } catch {
    return "";
  }
}

/** The id of the project open over the gallery, or "". The address holds it, so reloading or sharing keeps the project. */
export function useOpenProjectId(): string {
  // Coming here from a project's own page, the gallery first renders while the address is still that page's.
  // Waiting for the first effect skips that moment, which would flash the panel open and shut.
  const [arrived, setArrived] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setArrived(true), []);
  const id = useSyncExternalStore(subscribe, readAddress, () => "");
  return arrived ? id : "";
}

const STATE_KEY = "projectPanel";

/** pushState and replaceState fire no event of their own, and the panel listens for one. */
function announceAddressChange() {
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * Opens a project the way a modal route should: one new history entry at the project's own address, so Back closes
 * the panel and a reload shows the project's page. Left alone for modified clicks (new tab, new window), which
 * should follow the link as usual.
 */
export function openProjectOnClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
    return;
  }
  event.preventDefault();
  // The tag that says where the visitor came from stays, so a reload or a new tab still carries it.
  const ref = new URLSearchParams(window.location.search).get("ref");
  window.history.pushState({ [STATE_KEY]: true }, "", `${projectPath(id)}${ref ? `?${new URLSearchParams({ ref })}` : ""}`);
  announceAddressChange();
}

/**
 * Closes the panel. If the panel was opened by a click here, that click's history entry is undone with
 * Back, so closing leaves no dead step behind. A page opened straight on an old "/#<id>" link has nothing to
 * go back to, so the hash is just cleared.
 */
export function closeProject() {
  if (window.history.state?.[STATE_KEY]) {
    window.history.back();
    return;
  }
  window.history.replaceState(null, "", `/${window.location.search}`);
  announceAddressChange();
}
