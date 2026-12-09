import { createHmac, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";

const MAX_PAYLOAD_BYTES = 48 * 1024;
const MAX_CLOCK_SKEW_SECONDS = 300;
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/i;
const isEmail = (value) => typeof value === "string" && value.length <= 254 && EMAIL.test(value);

function authenticated(req, secret, payload) {
  const timestamp = req.headers["x-hos-timestamp"];
  const signature = req.headers["x-hos-signature"];
  if (typeof timestamp !== "string" || !/^\d{10}$/.test(timestamp) ||
      Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > MAX_CLOCK_SKEW_SECONDS ||
      typeof signature !== "string" || !/^[a-f0-9]{64}$/.test(signature)) return false;

  const expected = createHmac("sha256", secret).update(timestamp + "." + payload).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, MAIL_FROM, APPLICATION_EMAIL_TO, MAIL_RELAY_SECRET } = process.env;
  const port = Number(process.env.SMTP_PORT || 465);
  const recipients = (APPLICATION_EMAIL_TO ?? "").split(",").map(address => address.trim().toLowerCase());
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || ![465, 587].includes(port) || !isEmail(MAIL_FROM) || !recipients.every(isEmail) ||
      !/^[a-f0-9]{64}$/i.test(MAIL_RELAY_SECRET ?? "")) {
    return res.status(503).json({ error: "Mail relay is unavailable." });
  }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? "")) {
    return res.status(415).json({ error: "Expected JSON." });
  }
  const payload = req.body?.payload;
  if (typeof payload !== "string" || Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES) {
    return res.status(400).json({ error: "Invalid mail request." });
  }
  if (!authenticated(req, MAIL_RELAY_SECRET, payload)) {
    return res.status(401).json({ error: "Unauthorized request." });
  }

  let mail;
  try {
    mail = JSON.parse(payload);
  } catch {
    return res.status(400).json({ error: "Invalid mail request." });
  }
  if (!mail || typeof mail.applicationId !== "string" || !/^[a-f0-9]{24}$/.test(mail.applicationId) ||
      !["leadership", "receipt"].includes(mail.kind) || !isEmail(mail.applicant) ||
      typeof mail.html !== "string" || !mail.html.trim()) {
    return res.status(400).json({ error: "Invalid mail request." });
  }

  const leadership = mail.kind === "leadership";
  const recipient = leadership ? (mail.recipient || recipients[0]) : mail.applicant;
  if (leadership && (!isEmail(recipient) || !recipients.includes(recipient.toLowerCase()))) {
    return res.status(400).json({ error: "Recipient is outside the leadership allowlist." });
  }
  const sender = typeof mail.sender === "string" && /^[a-z0-9 ._'-]{1,80}$/i.test(mail.sender)
    ? mail.sender
    : "HOS Recruitment";

  try {
    const transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      requireTLS: port === 587,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
      tls: { minVersion: "TLSv1.2" },
      connectionTimeout: 5000,
      greetingTimeout: 5000,
      socketTimeout: 7000,
      dnsTimeout: 5000,
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    await transporter.sendMail({
      from: { name: sender, address: MAIL_FROM },
      to: [recipient],
      ...(leadership ? { replyTo: mail.applicant } : {}),
      subject: leadership ? "New HOS recruitment application" : "HOS application confirmation",
      html: mail.html,
      messageId: `<hos-recruitment.${mail.applicationId}.${mail.kind}@${MAIL_FROM.split("@")[1]}>`,
    });
    return res.status(200).json({ ok: true });
  } catch {
    console.error("Recruitment SMTP delivery failed", { kind: mail.kind });
    return res.status(502).json({ error: "Email delivery failed." });
  }
}
