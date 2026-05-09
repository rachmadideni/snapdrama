import { AppSidebar } from "@/components/studio/app-sidebar";
import { Button } from "@/components/ui/button";
import { Bell, Coins, User } from "lucide-react";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />

      <div className="ml-60 flex-1 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 border-b bg-background px-6 py-3 flex items-center justify-end gap-4">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md border bg-muted/40 text-sm">
              <Coins className="h-4 w-4 text-amber-500" />
              <span className="text-xs text-muted-foreground font-medium">AI Credits</span>
              <span className="font-semibold tabular-nums">12,450</span>
            </div>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <Bell className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <User className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 flex flex-col">{children}</main>
      </div>
    </div>
  );
}
