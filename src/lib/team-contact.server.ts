import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { Resend } from "resend";

const HOURLY_LIMIT = 5;

/** Emails a team on behalf of an approved partner. The address stays on the server. */
export const sendTeamMessage = createServerFn({ method: "POST" })
  .validator((data: { accessToken: string; teamId: string; subject: string; message: string }) => {
    const subject = String(data.subject ?? "")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 150);
    const message = String(data.message ?? "").trim();
    if (!data.accessToken) throw new Error("Please sign in again to send a message.");
    if (!subject) throw new Error("Please add a subject.");
    if (message.length < 10 || message.length > 4000) {
      throw new Error("Your message must be between 10 and 4000 characters.");
    }
    return { accessToken: data.accessToken, teamId: String(data.teamId), subject, message };
  })
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"] ?? import.meta.env.VITE_SUPABASE_URL;
    const serviceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
    const resendKey = process.env["RESEND_API_KEY"];
    if (!url || !serviceKey || !resendKey) {
      throw new Error("Messaging isn't set up on the server yet.");
    }
    const db = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: auth } = await db.auth.getUser(data.accessToken);
    const user = auth?.user;
    if (!user) throw new Error("Please sign in again to send a message.");
    const { data: profile } = await db
      .from("company_profiles")
      .select("company_name,contact_name,contact_email,status")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.status !== "approved") {
      throw new Error("Only approved partner accounts can send messages.");
    }
    const replyTo = String(profile.contact_email || user.email || "");

    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count, error: countError } = await db
      .from("team_contact_log")
      .select("id", { count: "exact", head: true })
      .eq("sender_id", user.id)
      .gte("created_at", since);
    if (countError) throw new Error("We couldn't send your message. Please try again later.");
    if ((count ?? 0) >= HOURLY_LIMIT) {
      throw new Error("You've sent several messages in the last hour. Please try again later.");
    }

    const { data: contact } = await db
      .from("team_contacts")
      .select("email")
      .eq("team_id", data.teamId)
      .maybeSingle();
    if (!contact) throw new Error("This team can't be contacted right now.");

    const { error } = await new Resend(resendKey).emails.send({
      from: process.env["MAIL_FROM"] ?? "HDP HyperHub <onboarding@resend.dev>",
      to: String(contact.email),
      replyTo,
      subject: `[HyperHub] ${data.subject}`,
      text: `${data.message}\n\n---\nFrom: ${profile.contact_name} (${profile.company_name}), ${replyTo}\nSent through the HDP HyperHub Portal. Reply to this email to answer directly.`,
    });
    if (error) {
      console.error("Resend API error:", error);
      throw new Error("We couldn't deliver your message. Please try again shortly.");
    }
    await db.from("team_contact_log").insert({ sender_id: user.id, team_id: data.teamId });
    return { ok: true as const };
  });
