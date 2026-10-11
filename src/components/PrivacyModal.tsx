import React, { useEffect } from "react";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  onClose: () => void;
}

export default function PrivacyModal({ onClose }: Props) {
  // Escape closes, matching every other modal in the app
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    // Fixed overlay so it always covers the app — previously an in-flow flex
    // child that collapsed inside the vault's column layout on the web.
    <div className="fixed inset-0 z-50 bg-background text-foreground text-[13px] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-10 flex items-center gap-2 px-3 border-b border-border shrink-0">
        <button
          onClick={onClose}
          aria-label="Back"
          className="w-7 h-7 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors bg-transparent border-none cursor-pointer p-0 shrink-0"
        >
          <ChevronLeft size={15} />
        </button>
        <ShieldCheck size={13} className="text-primary shrink-0" />
        <span className="text-sm font-semibold text-foreground">Privacy Policy</span>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="flex flex-col gap-5 text-[12px] leading-relaxed pb-4">
          <p className="text-[11px] text-muted-foreground">Last updated: June 2026</p>

          <Section title="What Tresor is">
            Tresor is a personal document vault app available on Windows and in the browser. It lets you store, organise, and encrypt important files on your device and optionally sync them across your own devices using a cloud account. We built Tresor for personal use — we have no interest in your data beyond making the app work for you.
          </Section>

          <Section title="What data we collect">
            <p className="text-muted-foreground mb-2">When you create an account and use cloud sync, we collect:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Your email address — used to identify your account</li>
              <li>A hashed password — we never store your password in plain text</li>
              <li>Profile names and colour settings</li>
              <li>Document metadata — file name, original file name, category, tags, notes, expiry date, and any document or ID number you enter or that is auto-detected from a scan</li>
              <li>Activity history — a log of the actions you take (such as adding, deleting, or exporting a file), the document name involved, and the device used, so your history stays consistent across your devices</li>
              <li>Encrypted file bytes — your actual files, encrypted before they leave your device</li>
            </ul>
            <p className="mt-2 text-muted-foreground">We do not collect your name, phone number, location, payment information, advertising identifiers, third-party analytics, or crash reports. The activity history above is stored only so you can see it across your own devices — it is never used for advertising, profiling, or analytics.</p>
          </Section>

          <Section title="How we use your data">
            <p className="text-muted-foreground mb-2">Each piece of data is collected for a specific reason:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li><strong className="text-foreground">Email & password</strong> — to authenticate you and protect your account</li>
              <li><strong className="text-foreground">Profile & metadata</strong> — to restore your vault when you log in on a new device</li>
              <li><strong className="text-foreground">Encrypted files</strong> — to sync your documents across your devices</li>
            </ul>
            <p className="mt-2 text-muted-foreground">We do not use your data for advertising, profiling, or any purpose beyond delivering the sync feature.</p>
          </Section>

          <Section title="Legal basis for processing">
            We process your data under the following legal bases as defined by GDPR:
            <ul className="list-disc list-inside space-y-1 text-muted-foreground mt-2">
              <li><strong className="text-foreground">Contract performance</strong> — processing your email and files is necessary to provide the sync service you signed up for</li>
              <li><strong className="text-foreground">Legitimate interest</strong> — storing your encrypted files is necessary to fulfil the core purpose of the app</li>
              <li><strong className="text-foreground">Legal obligation</strong> — we may retain minimal data if required by applicable law</li>
            </ul>
          </Section>

          <Section title="Encryption & security">
            <p className="text-muted-foreground mb-2">Your files are protected at multiple levels:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Files are encrypted on your device using AES-256-GCM before upload</li>
              <li>Encryption keys are derived from your vault password using PBKDF2-SHA256 (or, for profiles without a password, generated and stored only on your device) and never leave your device</li>
              <li>All data in transit is protected by HTTPS/TLS</li>
              <li>Your password is hashed before being stored — we cannot recover it</li>
              <li>Row-level security on our database ensures your data is only accessible by your account</li>
            </ul>
            <p className="mt-2 text-muted-foreground">We are technically unable to read your file contents even if we wanted to. Document metadata — including file names, tags, notes, and document or ID numbers — is stored unencrypted so it can be searched, sorted, and displayed in the app. Only the file contents themselves are encrypted; please avoid placing information in these fields that you would not want stored in plain text.</p>
          </Section>

          <Section title="Camera & document scanning">
            <p className="text-muted-foreground">When you use Smart Capture, Tresor accesses your device camera so you can photograph a document. The captured image and any text recognition (OCR) used to auto-fill the expiry date and document number are processed entirely on your own device — the camera feed and recognised text are never uploaded to us or any third party. Camera access is only requested at the moment you choose to capture a document.</p>
          </Section>

          <Section title="Who can see your data">
            <p className="text-muted-foreground">Your data is stored on <strong className="text-foreground">Supabase</strong>, our cloud infrastructure provider. Supabase stores your encrypted file bytes and account metadata but cannot decrypt your files. No third party has access to your data for any commercial purpose. We do not sell, rent, or share your data with anyone.</p>
          </Section>

          <Section title="Local storage">
            <p className="text-muted-foreground">Tresor stores your profile settings, document metadata, and folder structure locally on your device using browser local storage. This data never leaves your device unless you have cloud sync enabled. You can clear this data at any time by deleting your profiles within the app.</p>
          </Section>

          <Section title="Your rights (GDPR)">
            <p className="text-muted-foreground mb-2">If you are in the EU or UK, you have the following rights:</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li><strong className="text-foreground">Access</strong> — request a copy of all data we hold about you</li>
              <li><strong className="text-foreground">Deletion</strong> — permanently delete your account and all data via Account → Delete Account</li>
              <li><strong className="text-foreground">Portability</strong> — export your metadata in a readable format via the Backup feature</li>
              <li><strong className="text-foreground">Correction</strong> — edit any document metadata directly inside the app</li>
              <li><strong className="text-foreground">Restriction</strong> — contact us to restrict how we process your data</li>
              <li><strong className="text-foreground">Objection</strong> — contact us to object to any specific processing activity</li>
            </ul>
            <p className="mt-2 text-muted-foreground">To exercise any of these rights, email us at the address below. We will respond within 30 days.</p>
          </Section>

          <Section title="Data retention">
            Your data is kept for as long as your account is active. When you delete your account, all data — including encrypted files in the cloud, profile metadata, and your authentication record — is permanently deleted within 24 hours. We do not keep backups of deleted accounts.
          </Section>

          <Section title="Age restriction">
            Tresor is not intended for use by anyone under the age of 16. By creating an account, you confirm that you are at least 16 years old. If we become aware that a user is under 16, we will delete their account and data immediately.
          </Section>

          <Section title="Changes to this policy">
            If we make significant changes to this policy, we will notify you through an in-app message when you next open Tresor. The "Last updated" date at the top of this page will always reflect the most recent revision. Continued use of the app after a policy update constitutes acceptance of the revised terms.
          </Section>

          <Section title="Third-party services">
            <p className="text-muted-foreground">We use <strong className="text-foreground">Supabase</strong> (supabase.com) for authentication and cloud file storage. Supabase is GDPR-compliant and stores data in the EU by default. Their privacy policy is available at supabase.com/privacy. Beyond Supabase, no other third-party services receive your data.</p>
          </Section>

          <Section title="Contact">
            <p className="text-muted-foreground">For privacy questions, data requests, or to exercise your rights under GDPR, contact:</p>
            <p className="mt-1.5">
              <span className="text-primary">lorenzo.cardenio1203@gmail.com</span>
            </p>
            <p className="mt-1.5 text-muted-foreground">We aim to respond to all privacy-related requests within 30 days.</p>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className={cn("text-[11px] font-semibold text-foreground uppercase tracking-wider")}>{title}</p>
      <div className="text-[12px] text-muted-foreground">{children}</div>
    </div>
  );
}
