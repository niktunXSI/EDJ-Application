import { notFound } from "next/navigation";
import { CheckCircle2, Lightbulb } from "lucide-react";
import { EmptyState, PageHeader, Panel } from "@/components/app/page-header";
import { IdeaAutoRefresh, IdeaComposer } from "@/components/portal/idea-composer";
import { IDEA_PROGRESS, IDEA_STATUS_LABELS, type IdeaStatus } from "@/lib/domain";
import { formatDate, formatRelative } from "@/lib/format";
import { getHousehold } from "@/lib/server/services/household";
import { listIdeas } from "@/lib/server/services/ideas";
import { getPageContext } from "@/lib/server/session";
import type { Idea } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata = { title: "Ideas" };

const STATUS_STYLES: Record<IdeaStatus, string> = {
  received: "bg-[#f6ecd3] text-[#6a4c0f]",
  filed: "bg-[#e7edf4] text-[#2b4766]",
  in_development: "bg-[#e8e6f5] text-[#3b347f]",
  delivered: "bg-forest-800 text-white",
  not_filed: "bg-muted text-muted-foreground",
};

function Progress({ status }: { status: IdeaStatus }) {
  if (status === "not_filed") return null;
  const reached = IDEA_PROGRESS.indexOf(status);
  return (
    <ol className="mt-4 grid grid-cols-4 gap-2" aria-label="Progress">
      {IDEA_PROGRESS.map((step, i) => (
        <li key={step} className="min-w-0">
          <span className={cn("block h-1.5 rounded-full", i <= reached ? "bg-forest-700" : "bg-border")} aria-hidden />
          <span className={cn("mt-1.5 block truncate text-[11.5px]", i <= reached ? "font-medium text-foreground" : "text-muted-foreground")}>
            {IDEA_STATUS_LABELS[step]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function IdeaCard({ idea, now }: { idea: Idea; now: Date }) {
  return (
    <li className="px-5 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium", STATUS_STYLES[idea.status])}>
          {idea.status === "delivered" && <CheckCircle2 className="size-3.5" />}
          {IDEA_STATUS_LABELS[idea.status]}
        </span>
        <span className="text-[12px] text-muted-foreground">
          Shared {formatDate(idea.createdAt)}
          {idea.reference ? ` · Reference ${idea.reference}` : ""}
        </span>
      </div>
      {idea.summary && <p className="mt-3 text-[14.5px] font-semibold text-[#18231d]">{idea.summary}</p>}
      <blockquote className="mt-2 whitespace-pre-line border-l-[3px] border-[#d8c393] pl-3 text-[13.5px] leading-relaxed text-foreground/85">
        {idea.body}
      </blockquote>
      <Progress status={idea.status} />
      <ul className="mt-4 space-y-2">
        {[...idea.events].reverse().map((event, i) => (
          <li key={`${event.at}-${i}`} className="flex gap-2.5 text-[12.5px]">
            <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", i === 0 ? "bg-forest-700" : "bg-border")} aria-hidden />
            <span className="min-w-0 flex-1 leading-relaxed text-foreground/85">{event.message}</span>
            <span className="shrink-0 text-muted-foreground">{formatRelative(event.at, now)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default async function IdeasPage() {
  const context = await getPageContext();
  if (!context) notFound();
  const [ideas, household] = await Promise.all([listIdeas(context.householdId), getHousehold(context.householdId)]);
  const now = new Date();

  return (
    <div>
      <IdeaAutoRefresh active={ideas.some((i) => i.status === "received" || i.status === "in_development")} />
      <PageHeader
        title="Ideas"
        description={`Tell us what would make Online Access better. Your idea goes to ${household.advisor.name}'s team and our product group, and you can follow it here.`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Panel title="Share an idea">
          <IdeaComposer />
        </Panel>
        <Panel title="Your ideas" description="Updates appear here as your idea moves forward." bodyClassName="p-0">
          {ideas.length === 0 ? (
            <EmptyState
              icon={<Lightbulb className="size-5" />}
              title="No ideas yet"
              description="Ideas from clients like you shape what we build next."
            />
          ) : (
            <ul className="divide-y divide-border/60">
              {ideas.map((idea) => (
                <IdeaCard key={idea.id} idea={idea} now={now} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
