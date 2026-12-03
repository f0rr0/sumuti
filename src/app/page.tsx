import Workspace from "@/components/sumuti/workspace";
import type { WorkspaceView } from "@/components/sumuti/workspace";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view: requested } = await searchParams;
  let view: WorkspaceView = "service";
  if (
    requested === "evidence" ||
    requested === "audit" ||
    requested === "guest"
  ) {
    view = requested;
  }
  return <Workspace view={view} />;
}
