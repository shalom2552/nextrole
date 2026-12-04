import { Building2, CalendarDays, FileText, LayoutDashboard, Settings } from "lucide-react";
import { expect, test } from "vitest";
import { entityNav } from "../entities/parts";
import { footerPages } from "../footer";
import { libraryPages } from "../library";
import { workspacePages } from "../workspace";
import { isCurrent, type Nav, navLink, phoneNav } from "./nav";

const nav: Nav = {
  sections: [
    {
      label: "Workspace",
      items: [
        { path: "/", label: "Dashboard", icon: LayoutDashboard, phoneTab: true },
        { path: "/docs", label: "Docs", icon: FileText },
        { path: "/calendar", label: "Calendar", icon: CalendarDays, phoneTab: true },
      ],
    },
    { label: "Collections", items: [{ path: "/organizations", label: "Organizations", icon: Building2, phoneTab: true }] },
  ],
  footer: [{ path: "/settings", label: "Settings", icon: Settings }],
};

const labels = (items: readonly { label: string }[]) => items.map((item) => item.label);

test("entries marked phoneTab are the tabs, in nav order across sections", () => {
  expect(labels(phoneNav(nav).tabs)).toEqual(["Dashboard", "Calendar", "Organizations"]);
});

test("every other entry goes to More, grouped by section, the footer last and unlabeled, empty groups dropped", () => {
  expect(phoneNav(nav).more.map((group) => [group.label, labels(group.items)])).toEqual([
    ["Workspace", ["Docs"]],
    [undefined, ["Settings"]],
  ]);
});

test("the app's phone tabs leave room for More: four at most", () => {
  const tabs = [...workspacePages, ...entityNav.records, ...entityNav.library, ...libraryPages, ...footerPages].filter((item) => item.phoneTab);
  expect(tabs.length).toBeLessThanOrEqual(4);
});

test("an entry is current on its path and below it; the root only on itself", () => {
  const [dashboard, docs] = nav.sections[0]?.items ?? [];
  if (!dashboard || !docs) throw new Error("fixture is missing entries");
  expect(isCurrent(docs, "/docs")).toBe(true);
  expect(isCurrent(docs, "/docs/1")).toBe(true);
  expect(isCurrent(docs, "/docsx")).toBe(false);
  expect(isCurrent(dashboard, "/")).toBe(true);
  expect(isCurrent(dashboard, "/docs")).toBe(false);
});

test("an item links to its first section's page, and replaces the entry only on that very page", () => {
  const settings = { path: "/settings", label: "Settings", icon: Settings, pages: [{ path: "/settings/general", page: () => null as never }] } as const;
  expect(navLink(settings, "/contacts")).toEqual({ to: "/settings/general", replace: false });
  expect(navLink(settings, "/settings/general")).toEqual({ to: "/settings/general", replace: true });

  const contacts = { path: "/contacts", label: "Contacts", icon: Building2 };
  expect(navLink(contacts, "/contacts")).toEqual({ to: "/contacts", replace: true });
  expect(navLink(contacts, "/contacts/1")).toEqual({ to: "/contacts", replace: false });
});
