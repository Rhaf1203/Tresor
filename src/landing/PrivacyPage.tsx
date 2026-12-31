import React from "react";
import { ArrowLeft } from "lucide-react";
import TresorIcon from "@/components/TresorIcon";
import { handleNav } from "./nav";
import { FOCUS } from "./styles";

const COLUMN = "mx-auto w-full max-w-[760px] px-[20px] sm:px-[32px]";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-[14px]">
      <h2 className="m-0 text-[22px] font-semibold tracking-[-0.015em] text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <div className="landing min-h-dvh bg-background text-foreground antialiased">
      <header className="sticky top-0 z-50 border-b border-border bg-background">
        <div className={`${COLUMN} flex h-[64px] items-center justify-between`}>
          <a href="/" onClick={handleNav} className={`flex min-h-[44px] items-center gap-[9px] rounded-[6px] text-[18px] font-semibold tracking-[-0.01em] text-foreground no-underline ${FOCUS}`}>
            <TresorIcon size={22} className="text-primary" />
            Tresor
          </a>
          <a href="/" onClick={handleNav} className={`nav-link flex min-h-[44px] items-center gap-[8px] rounded-[8px] px-[12px] text-[15px] font-medium no-underline ${FOCUS}`}>
            <ArrowLeft size={16} aria-hidden="true" />
            Back to home
          </a>
        </div>
      </header>

      <main className={`${COLUMN} pb-[96px] pt-[56px] sm:pt-[80px]`}>
        <h1 className="text-[38px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[52px]">Privacy Policy</h1>
        <p className="mt-[14px] text-[16px] text-muted-foreground">Last updated: December 2026</p>

        <div className="policy mt-[48px] flex flex-col gap-[44px]">
          <Section title="What Tresor is">
            <p>Tresor is a personal document vault app available on Windows and in the browser. It lets you store, organise, and encrypt important files on your device and optionally sync them across your own devices using a cloud account. We built Tresor for personal use — we have no interest in your data beyond making the app work for you.</p>
          </Section>

          <Section title="What data we collect">
            <p>When you create an account and use cloud sync, we collect:</p>
            <ul>
              <li>Your email address — used to identify your account</li>
              <li>A hashed password — we never store your password in plain text</li>
              <li>Profile names and colour settings</li>
              <li>Document metadata — file name, original file name, category, tags, notes, expiry date, and any document or ID number you enter or that is auto-detected from a scan</li>
              <li>Activity history — a log of the actions you take (such as adding, deleting, or exporting a file), the document name involved, and the device used, so your history stays consistent across your devices</li>
              <li>Encrypted file bytes — your actual files, encrypted before they leave your device</li>
            </ul>
            <p>We do not collect your name, phone number, location, payment information, advertising identifiers, third-party analytics, or crash reports. The activity history above is stored only so you can see it across your own devices — it is never used for advertising, profiling, or analytics.</p>
          </Section>

          <Section title="How we use your data">
            <p>Each piece of data is collected for a specific reason:</p>
            <ul>
              <li><strong>Email &amp; password</strong> — to authenticate you and protect your account</li>
              <li><strong>Profile &amp; metadata</strong> — to restore your vault when you log in on a new device</li>
              <li><strong>Encrypted files</strong> — to sync your documents across your devices</li>
            </ul>
            <p>We do not use your data for advertising, profiling, or any purpose beyond delivering the sync feature.</p>
          </Section>

          <Section title="Legal basis for processing">
            <p>We process your data under the following legal bases as defined by GDPR:</p>
            <ul>
              <li><strong>Contract performance</strong> — processing your email and files is necessary to provide the sync service you signed up for</li>
              <li><strong>Legitimate interest</strong> — storing your encrypted files is necessary to fulfil the core purpose of the app</li>
              <li><strong>Legal obligation</strong> — we may retain minimal data if required by applicable law</li>
            </ul>
          </Section>

          <Section title="Encryption &amp; security">
            <p>Your files are protected at multiple levels:</p>
            <ul>
              <li>Files are encrypted on your device using AES-256-GCM before upload</li>
              <li>Encryption keys are derived from your vault password using PBKDF2-SHA256 and never leave your device</li>
              <li>All data in transit is protected by HTTPS/TLS</li>
              <li>Your password is hashed before being stored — we cannot recover it</li>
              <li>Row-level security on our database ensures your data is only accessible by your account</li>
            </ul>
            <p>We are technically unable to read your file contents even if we wanted to. Document metadata — including file names, tags, notes, and document or ID numbers — is stored unencrypted so it can be searched, sorted, and displayed in the app. Only the file contents themselves are encrypted; please avoid placing information in these fields that you would not want stored in plain text.</p>
          </Section>

          <Section title="Camera &amp; document scanning">
            <p>When you use Smart Capture, Tresor accesses your device camera so you can photograph a document. The captured image and any text recognition (OCR) used to auto-fill the expiry date and document number are processed entirely on your own device — the camera feed and recognised text are never uploaded to us or any third party. Camera access is only requested at the moment you choose to capture a document.</p>
          </Section>

          <Section title="Who can see your data">
            <p>Your data is stored on <strong>Supabase</strong>, our cloud infrastructure provider. Supabase stores your encrypted file bytes and account metadata but cannot decrypt your files. No third party has access to your data for any commercial purpose. We do not sell, rent, or share your data with anyone.</p>
          </Section>

          <Section title="Local storage">
            <p>Tresor stores your profile settings, document metadata, and folder structure locally on your device using browser local storage. This data never leaves your device unless you have cloud sync enabled. You can clear this data at any time by deleting your profiles within the app.</p>
          </Section>

          <Section title="Your rights (GDPR)">
            <p>If you are in the EU or UK, you have the following rights:</p>
            <ul>
              <li><strong>Access</strong> — request a copy of all data we hold about you</li>
              <li><strong>Deletion</strong> — permanently delete your account and all data via Account → Delete Account</li>
              <li><strong>Portability</strong> — export your metadata in a readable format via the Backup feature</li>
              <li><strong>Correction</strong> — edit any document metadata directly inside the app</li>
              <li><strong>Restriction</strong> — contact us to restrict how we process your data</li>
              <li><strong>Objection</strong> — contact us to object to any specific processing activity</li>
            </ul>
            <p>To exercise any of these rights, email us at the address below. We will respond within 30 days.</p>
          </Section>

          <Section title="Data retention">
            <p>Your data is kept for as long as your account is active. When you delete your account, all data — including encrypted files in the cloud, profile metadata, and your authentication record — is permanently deleted within 24 hours. We do not keep backups of deleted accounts.</p>
          </Section>

          <Section title="Age restriction">
            <p>Tresor is not intended for use by anyone under the age of 16. By creating an account, you confirm that you are at least 16 years old. If we become aware that a user is under 16, we will delete their account and data immediately.</p>
          </Section>

          <Section title="Changes to this policy">
            <p>If we make significant changes to this policy, we will notify you through an in-app message when you next open Tresor. The "Last updated" date at the top of this page will always reflect the most recent revision. Continued use of the app after a policy update constitutes acceptance of the revised terms.</p>
          </Section>

          <Section title="Third-party services">
            <p>We use <strong>Supabase</strong> (supabase.com) for authentication and cloud file storage. Our database and file storage are hosted in Singapore. Their privacy policy is available at supabase.com/privacy. Beyond Supabase, no other third-party services receive your data.</p>
          </Section>

          <Section title="Contact">
            <p>For privacy questions, data requests, or to exercise your rights under GDPR, contact:</p>
            <p>
              <a href="mailto:lorenzo.cardenio1203@gmail.com" className="text-link">
                lorenzo.cardenio1203@gmail.com
              </a>
            </p>
            <p>We aim to respond to all privacy-related requests within 30 days.</p>
          </Section>

        </div>
      </main>

      <footer className="border-t border-border py-[32px]">
        <p className={`${COLUMN} text-[15px] text-muted-foreground`}>© {new Date().getFullYear()} Tresor. All rights reserved.</p>
      </footer>
    </div>
  );
}
