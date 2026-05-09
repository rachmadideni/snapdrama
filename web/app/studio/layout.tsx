"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PipelineTabs, PipelineStage } from "@/components/pipeline-tabs";
import { AppSidebar } from "@/components/studio/app-sidebar";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Bell, Coins, User } from "lucide-react";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [activeStage, setActiveStage] = useState<PipelineStage>("story");
  const [activeStep, setActiveStep] = useState<string>("brief");

  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />

      {/* Main content — offset by sidebar width */}
      <div className="ml-60 flex-1 flex flex-col min-h-screen">
        {/* Top header */}
        <header className="sticky top-0 z-30 border-b bg-background px-6 py-3 flex items-center justify-between gap-4">
          {/* Left: back + title */}
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0"
              onClick={() => router.back()}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight truncate">
                SnapDrama Studio
              </h1>
              <p className="text-xs text-muted-foreground leading-tight">
                AI-native microdrama production
              </p>
            </div>
          </div>

          {/* Right: credits + bell + avatar */}
          <div className="flex items-center gap-2 shrink-0">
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

        {/* Pipeline tabs — unchanged, all props preserved */}
        <PipelineTabs
          activeStage={activeStage}
          activeStep={activeStep}
          onStageChange={(stage) => {
            setActiveStage(stage);
            setActiveStep("");
          }}
          onStepChange={(_, step) => setActiveStep(step)}
        />

        {/* Page content */}
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
