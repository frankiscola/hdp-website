import { Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { fetchMyProfile } from "../data/companies";
import { sendTeamMessage } from "../lib/team-contact.server";
import { supabase } from "../lib/supabase";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";

// One request shared by every card.
let contactable: Promise<Set<string>> | null = null;
function loadContactable() {
  contactable ??= (async () => {
    if (!supabase) return new Set<string>();
    const { data } = await supabase.rpc("contactable_team_ids");
    return new Set((data ?? []) as string[]);
  })();
  return contactable;
}

const field =
  "mt-1 w-full rounded-2xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary";
const action =
  "rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50";

export function TeamContact({ team }: { team: { id: string; name: string } }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    loadContactable().then((ids) => setShow(ids.has(team.id)));
  }, [team.id]);

  if (!show) return null;
  return (
    <Dialog>
      <DialogTrigger className="relative mt-4 flex items-center justify-center gap-2 rounded-full border border-primary/40 px-4 py-2 text-sm font-semibold text-primary-glow hover:bg-primary/10">
        <Mail className="h-4 w-4" /> Contact team
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-3xl">
        <DialogTitle>Message {team.name}</DialogTitle>
        <MessageForm teamId={team.id} />
      </DialogContent>
    </Dialog>
  );
}

function MessageForm({ teamId }: { teamId: string }) {
  const [approved, setApproved] = useState<boolean | null>(null);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchMyProfile()
      .then((p) => setApproved(p?.status === "approved"))
      .catch(() => setApproved(false));
  }, []);

  async function send() {
    setStatus("sending");
    setError("");
    try {
      const session = await supabase?.auth.getSession();
      const accessToken = session?.data.session?.access_token ?? "";
      await sendTeamMessage({ data: { accessToken, teamId, subject, message } });
      setStatus("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStatus("idle");
    }
  }

  if (approved === null) return <DialogDescription>Checking your account…</DialogDescription>;
  if (!approved) {
    return (
      <DialogDescription>
        Only approved partner companies can message teams. Sign in with your partner account in the
        HyperHub company area, or request access there.
      </DialogDescription>
    );
  }
  if (status === "sent") {
    return <DialogDescription role="status">Your message has been sent.</DialogDescription>;
  }
  return (
    <div className="space-y-4">
      <DialogDescription>
        Your name, company and email are included so the team can reply to you.
      </DialogDescription>
      <label className="block text-sm">
        Subject
        <input
          className={field}
          value={subject}
          maxLength={150}
          onChange={(e) => setSubject(e.target.value)}
        />
      </label>
      <label className="block text-sm">
        Message
        <textarea
          className={field}
          rows={6}
          value={message}
          maxLength={4000}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        type="button"
        className={action}
        disabled={status === "sending" || !subject.trim() || message.trim().length < 10}
        onClick={send}
      >
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
    </div>
  );
}
