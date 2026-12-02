import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

interface NotifyRequestBody {
  event: string;
  projectTitle: string;
  recipientEmail?: string;
  actorName: string;
  details: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as NotifyRequestBody;
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    const port = Number(process.env.SMTP_PORT || "587");
    const adminEmail = process.env.ADMIN_EMAIL?.trim();
    const from = process.env.SMTP_FROM?.trim() || user || "noreply@aronlabz.com";

    const to = body.recipientEmail?.trim() || adminEmail;

    if (!host || !user || !pass || !to) {
      return NextResponse.json({
        ok: true,
        skipped: true,
        reason: "SMTP or recipient email not configured in environment variables.",
      });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    const subjectMap: Record<string, string> = {
      new_request: `[Aronlabz PCB] New Request: ${body.projectTitle}`,
      assigned: `[Aronlabz PCB] Engineer Assigned: ${body.projectTitle}`,
      stage_update: `[Aronlabz PCB] Progress Update: ${body.projectTitle}`,
      new_meeting: `[Aronlabz PCB] Call Scheduled: ${body.projectTitle}`,
    };

    await transporter.sendMail({
      from,
      to,
      subject: subjectMap[body.event] || `[Aronlabz PCB] Update: ${body.projectTitle}`,
      text: [
        `Project: ${body.projectTitle}`,
        `By: ${body.actorName}`,
        `Details: ${body.details}`,
        "",
        "— Aronlabz PCB Engineering Portal",
      ].join("\n"),
    });

    return NextResponse.json({ ok: true, skipped: false });
  } catch (err) {
    console.error("Notify email error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to dispatch notification email." },
      { status: 500 }
    );
  }
}

