import { AgentPipelineStepper } from "@/components/agent-pipeline-stepper";
import { BriefForm } from "@/components/brief-form";
import { Separator } from "@/components/ui/separator";

export default function NewProjectPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b px-6 py-3 flex items-center justify-between">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">SnapDrama</span>
          <span>▸</span>
          <span>Studio</span>
          <span>▸</span>
          <span className="text-foreground">New Project</span>
        </nav>
        <div className="h-7 w-7 rounded-full bg-muted flex items-center justify-center text-xs font-medium">
          U
        </div>
      </header>

      {/* Main */}
      <main className="mx-auto max-w-2xl px-6 py-10 space-y-8">
        <AgentPipelineStepper activeStage="story" />
        <Separator />
        <BriefForm />
      </main>
    </div>
  );
}
