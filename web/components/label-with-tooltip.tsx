"use client";

import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface LabelWithTooltipProps {
  htmlFor?: string;
  label: string;
  tip: string;
}

export function LabelWithTooltip({ htmlFor, label, tip }: LabelWithTooltipProps) {
  return (
    <div className="flex items-center gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      <TooltipProvider delay={200}>
        <Tooltip>
          <TooltipTrigger
            className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-muted text-muted-foreground text-[10px] font-semibold cursor-help select-none leading-none"
          >
            ?
          </TooltipTrigger>
          <TooltipContent side="right" className="max-w-56 text-xs leading-relaxed">
            {tip}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </div>
  );
}
