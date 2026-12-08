import { Phone } from "lucide-react";
import { Panel } from "@/components/app/page-header";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import type { BranchTeam } from "@/lib/types";

function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function BranchTeamPanel({ team, className }: { team: BranchTeam; className?: string }) {
  return (
    <Panel
      className={className}
      title={<span id="branch-team-heading">Your branch team</span>}
      description={`${team.branch}. For urgent questions, call instead of waiting on a reply.`}
      bodyClassName="p-0"
      labelledBy="branch-team-heading"
    >
      <ul className="divide-y divide-border/60">
        {team.members.map((m) => (
          <li key={`${m.name}-${m.role}`} className="flex items-start gap-3 px-5 py-3.5">
            <Avatar className="size-9">
              <AvatarFallback className="bg-forest-800 text-[12px] font-semibold text-white" aria-hidden>
                {initials(m.name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 text-[13px]">
              <p className="font-medium text-foreground">{m.name}</p>
              <p className="text-muted-foreground">{m.role}</p>
              {m.phone ? (
                <a
                  href={telHref(m.phone)}
                  aria-label={`Call ${m.name}, ${m.role}, at ${m.phone}`}
                  className="mt-1 inline-flex items-center gap-1.5 font-medium text-forest-800 underline-offset-4 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest-700"
                >
                  <Phone aria-hidden className="size-3.5" /> {m.phone}
                </a>
              ) : (
                <p className="mt-1 text-muted-foreground">No phone number on file</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
