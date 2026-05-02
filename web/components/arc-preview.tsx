"use client";

interface ArcData {
  title?: string;
  theme?: string;
  hookPremise?: string;
  twist?: string;
}

interface ArcPreviewProps {
  data: ArcData | null;
  isVisible: boolean;
}

export function ArcPreview({ data, isVisible }: ArcPreviewProps) {
  if (!isVisible) return null;

  return (
    <div className="rounded-lg border bg-card p-4 space-y-2">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
        Live preview
      </p>
      <PreviewRow label="Title" value={data?.title} />
      <PreviewRow label="Theme" value={data?.theme} />
      <PreviewRow label="Hook" value={data?.hookPremise} />
      <PreviewRow label="Twist" value={data?.twist} />
    </div>
  );
}

function PreviewRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex gap-3 text-sm">
      <span className="w-12 shrink-0 text-muted-foreground">{label}:</span>
      {value ? (
        <span className="text-foreground">"{value}"</span>
      ) : (
        <span className="h-4 w-48 rounded bg-muted animate-pulse" />
      )}
    </div>
  );
}
