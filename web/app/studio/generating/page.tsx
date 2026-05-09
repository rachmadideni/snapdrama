import { GeneratingView } from "./generating-view";

interface PageProps {
  searchParams: Promise<{ jobId?: string; projectId?: string }>;
}

export default async function GeneratingPage({ searchParams }: PageProps) {
  const { jobId, projectId } = await searchParams;

  if (!jobId || jobId === "undefined" || jobId === "null") {
    return (
      <div className="min-h-screen flex items-center justify-center text-muted-foreground text-sm">
        No job ID provided. <a href="/" className="ml-1 underline">Start new project</a>
      </div>
    );
  }

  return <GeneratingView jobId={jobId} projectId={projectId} />;
}
