"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Lightbulb, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, errorMessage, fieldErrors } from "@/lib/api-client";
import type { Idea } from "@/lib/types";

const STARTERS = ["I wish I could…", "It would help me if…", "It's hard to find…"];

export function IdeaComposer() {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setError(null);
    try {
      await apiFetch<Idea>("/api/ideas", { method: "POST", body: { body } });
      setBody("");
      toast.success("Thank you for your idea", { description: "We're sharing it with your advisor's team. You can follow it below." });
      router.refresh();
    } catch (err) {
      setError(fieldErrors(err).body ?? null);
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <Label htmlFor="idea" className="mb-1.5">
          What would make Online Access better for you?
        </Label>
        <Textarea
          id="idea"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={6}
          maxLength={2000}
          placeholder="Describe what you were trying to do and what would have helped."
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {STARTERS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setBody((b) => (b ? b : `${s} `))}
              className="rounded-full border border-border px-2.5 py-0.5 text-[12px] text-muted-foreground hover:border-forest-700 hover:text-forest-800"
            >
              {s}
            </button>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11.5px] text-muted-foreground">
          <span className="text-destructive">{error}</span>
          <span className="tabular">{body.length.toLocaleString()} / 2,000</span>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11.5px] leading-relaxed text-muted-foreground">Please leave out account numbers and other personal details.</p>
        <Button type="submit" disabled={sending || body.trim().length < 20}>
          {sending ? <Loader2 className="animate-spin" /> : <Lightbulb />} Share idea
        </Button>
      </div>
    </form>
  );
}

/** Refreshes the page while an idea waits for its first update from the feedback agent. */
export function IdeaAutoRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}
