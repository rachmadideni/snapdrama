"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  FolderOpen,
  Film,
  LayoutTemplate,
  Users,
  Mic,
  Image,
  BarChart2,
  Wand2,
  Play,
  Plus,
  Crown,
  ChevronDown,
  Calculator,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV_ITEMS = [
  { href: "/", icon: LayoutDashboard, label: "Dashboard", exact: true },
  { href: "/projects", icon: FolderOpen, label: "Projects" },
  { href: "/episodes", icon: Film, label: "Episodes" },
  { href: "/templates", icon: LayoutTemplate, label: "Templates" },
  { href: "/characters", icon: Users, label: "Characters" },
  { href: "/voice", icon: Mic, label: "Voice & Audio" },
  { href: "/media-library", icon: Image, label: "Media Library" },
  { href: "/analytics", icon: BarChart2, label: "Analytics" },
  { href: "/ai-tools", icon: Wand2, label: "AI Tools" },
  { href: "/studio/token-calculator", icon: Calculator, label: "Token Calculator" },
  { href: "/studio/settings/models", icon: SlidersHorizontal, label: "Model Settings" },
] as const;

export function AppSidebar() {
  const pathname = usePathname();

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <aside className="fixed left-0 top-0 h-screen w-60 border-r bg-background flex flex-col z-40 select-none">
      {/* Logo */}
      <div className="px-4 py-4 flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-foreground flex items-center justify-center shrink-0">
          <Play className="h-4 w-4 text-background fill-background" />
        </div>
        <span className="font-bold text-lg tracking-tight">
          <span>Snap</span>
          <span className="text-muted-foreground font-medium">Drama</span>
        </span>
      </div>

      {/* New Project CTA */}
      <div className="px-3 pb-3">
        <Button render={<Link href="/" />} className="w-full flex items-center justify-center gap-2" variant="outline">
          <Plus className="h-4 w-4 shrink-0" />
          New Project
        </Button>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 space-y-0.5 overflow-y-auto pb-2">
        {NAV_ITEMS.map((item) => {
          const { href, icon: Icon, label } = item;
          const exact = "exact" in item ? item.exact : undefined;
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                isActive(href, exact)
                  ? "bg-accent text-accent-foreground font-medium"
                  : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Upgrade to Pro */}
      <div className="mx-3 mb-3 p-3 rounded-lg border bg-muted/40">
        <div className="flex items-center gap-2 mb-1">
          <Crown className="h-4 w-4 text-amber-500" />
          <span className="text-sm font-semibold">Upgrade to Pro</span>
        </div>
        <p className="text-xs text-muted-foreground mb-2.5 leading-relaxed">
          Unlock more AI credits, premium voices, and export without watermark.
        </p>
        <Button size="sm" className="w-full">
          Upgrade Now
        </Button>
      </div>

      {/* User profile */}
      <div className="px-3 py-3 border-t flex items-center gap-3 cursor-pointer hover:bg-accent/40 transition-colors">
        <div className="h-8 w-8 rounded-full bg-muted border flex items-center justify-center shrink-0">
          <span className="text-xs font-semibold">A</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate leading-tight">Aditya Pratama</p>
          <p className="text-xs text-muted-foreground truncate">Creator Plan</p>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
      </div>
    </aside>
  );
}
