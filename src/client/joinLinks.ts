import type { View } from "../shared/protocol.ts";

type Invite = Pick<Extract<View, { role: "host" }>, "code" | "link" | "alternatives" | "fixedBase">;

export function joinLinks(view: Invite, page: Pick<Location, "protocol" | "hostname" | "origin">) {
  const links = [view.link, ...(view.alternatives ?? [])];
  const loopback = /^(localhost\.?|127\.\d+\.\d+\.\d+|\[::1\])$/i.test(page.hostname);
  if (!view.fixedBase && page.protocol === "https:" && !loopback)
    links.unshift(page.origin + "/join/" + view.code);
  return [...new Set(links)];
}
