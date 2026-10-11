import React from "react";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import TresorIcon from "@/components/TresorIcon";

const AMBER = "#E8A020";

function navigateTo(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: AMBER }}>
        {title}
      </h2>
      <div className="text-[14px] leading-relaxed" style={{ color: "#a89f91" }}>
        {children}
      </div>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <div className="min-h-screen antialiased"
         style={{ background: "#0f0e0c", color: "#f0ebe0", fontFamily: "'Inter', system-ui, sans-serif" }}>

      {/* Navbar */}
      <header className="sticky top-0 z-50"
              style={{ background: "rgba(15,14,12,0.92)", backdropFilter: "blur(14px)", borderBottom: "1px solid #1e1c18" }}>
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-6">
          <button
            type="button"
            onClick={() => navigateTo("/")}
            aria-label="Back to home"
            className="flex items-center gap-1.5 text-sm transition-colors rounded px-1.5 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E8A020]"
            style={{ color: "#a89f91", background: "none", border: "none", cursor: "pointer" }}
            onMouseEnter={e => (e.currentTarget.style.color = "#f0ebe0")}
            onMouseLeave={e => (e.currentTarget.style.color = "#a89f91")}
          >
            <ArrowLeft size={14} />
            Back
          </button>
          <span style={{ color: "#2a2520" }}>|</span>
          <div className="flex items-center gap-2">
            <TresorIcon size={15} className="text-[#E8A020]" />
            <span className="text-[13px] font-semibold tracking-tight">Tresor</span>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-3xl px-6 py-16">
        {/* Page title */}
        <div className="mb-12 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck size={18} style={{ color: AMBER }} />
            <span className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: AMBER }}>
              Legal
            </span>
          </div>
          <h1 className="text-4xl font-bold tracking-tight" style={{ color: "#f0ebe0" }}>
            Privacy Policy
          </h1>
          <p className="text-sm" style={{ color: "#9e9484" }}>Last updated: June 2026</p>
        </div>

        <div className="flex flex-col gap-10" style={{ borderTop: "1px solid #1e1c18", paddingTop: "2.5rem" }}>

          <Section title="What Tresor is">
            Tresor is a personal document vault app available on Windows and in the browser. It lets you store, organise, and encrypt important files on your device and optionally sync them across your own devices using a cloud account. We built Tresor for personal use — we have no interest in your data beyond making the app work for you.
          </Section>

          <Section title="What data we collect">
            <p style={{ color: "#a89f91", marginBottom: "0.75rem" }}>When you create an account and use cloud sync, we collect:</p>
            <ul style={{ listStyleType: "disc", paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.375rem", color: "#a89f91" }}>
              <li>Your email address — used to identify your account</li>
              <li>A hashed password — we never store your password in plain text</li>
              <li>Profile names and colour settings</li>
              <li>Document metadata — file name, original file name, category, tags, notes, expiry date, and any document or ID number you enter or that is auto-detected from a scan</li>
              <li>Activity history — a log of the actions you take (such as adding, deleting, or exporting a file), the document name involved, and the device used, so your history stays consistent across your devices</li>
              <li>Encrypted file bytes — your actual files, encrypted before they leave your device</li>
            </ul>
            <p style={{ marginTop: "0.75rem", color: "#a89f91" }}>We do not collect your name, phone number, location, payment information, advertising identifiers, third-party analytics, or crash reports. The activity history above is stored only so you can see it across your own devices — it is never used for advertising, profiling, or analytics.</p>
          </Section>

          <Section title="How we use your data">
            <p style={{ color: "#a89f91", marginBottom: "0.75rem" }}>Each piece of data is collected for a specific reason:</p>
            <ul style={{ listStyleType: "disc", paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.375rem", color: "#a89f91" }}>
              <li><strong style={{ color: "#f0ebe0" }}>Email &amp; password</strong> — to authenticate you and protect your account</li>
              <li><strong style={{ color: "#f0ebe0" }}>Profile &amp; metadata</strong> — to restore your vault when you log in on a new device</li>
              <li><strong style={{ color: "#f0ebe0" }}>Encrypted files</strong> — to sync your documents across your devices</li>
            </ul>
            <p style={{ marginTop: "0.75rem", color: "#a89f91" }}>We do not use your data for advertising, profiling, or any purpose beyond delivering the sync feature.</p>
          </Section>

          <Section title="Legal basis for processing">
            We process your data under the following legal bases as defined by GDPR:
            <ul style={{ listStyleType: "disc", paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.375rem", marginTop: "0.75rem", color: "#a89f91" }}>
              <li><strong style={{ color: "#f0ebe0" }}>Contract performance</strong> — processing your email and files is necessary to provide the sync service you signed up for</li>
              <li><strong style={{ color: "#f0ebe0" }}>Legitimate interest</strong> — storing your encrypted files is necessary to fulfil the core purpose of the app</li>
              <li><strong style={{ color: "#f0ebe0" }}>Legal obligation</strong> — we may retain minimal data if required by applicable law</li>
            </ul>
          </Section>

          <Section title="Encryption &amp; security">
            <p style={{ color: "#a89f91", marginBottom: "0.75rem" }}>Your files are protected at multiple levels:</p>
            <ul style={{ listStyleType: "disc", paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.375rem", color: "#a89f91" }}>
              <li>Files are encrypted on your device using AES-256-GCM before upload</li>
              <li>Encryption keys are derived from your vault password using PBKDF2-SHA256 and never leave your device</li>
              <li>All data in transit is protected by HTTPS/TLS</li>
              <li>Your password is hashed before being stored — we cannot recover it</li>
              <li>Row-level security on our database ensures your data is only accessible by your account</li>
            </ul>
            <p style={{ marginTop: "0.75rem", color: "#a89f91" }}>We are technically unable to read your file contents even if we wanted to. Document metadata — including file names, tags, notes, and document or ID numbers — is stored unencrypted so it can be searched, sorted, and displayed in the app. Only the file contents themselves are encrypted; please avoid placing information in these fields that you would not want stored in plain text.</p>
          </Section>

          <Section title="Camera &amp; document scanning">
            <p style={{ color: "#a89f91" }}>When you use Smart Capture, Tresor accesses your device camera so you can photograph a document. The captured image and any text recognition (OCR) used to auto-fill the expiry date and document number are processed entirely on your own device — the camera feed and recognised text are never uploaded to us or any third party. Camera access is only requested at the moment you choose to capture a document.</p>
          </Section>

          <Section title="Who can see your data">
            Your data is stored on <strong style={{ color: "#f0ebe0" }}>Supabase</strong>, our cloud infrastructure provider. Supabase stores your encrypted file bytes and account metadata but cannot decrypt your files. No third party has access to your data for any commercial purpose. We do not sell, rent, or share your data with anyone.
          </Section>

          <Section title="Local storage">
            Tresor stores your profile settings, document metadata, and folder structure locally on your device using browser local storage. This data never leaves your device unless you have cloud sync enabled. You can clear this data at any time by deleting your profiles within the app.
          </Section>

          <Section title="Your rights (GDPR)">
            <p style={{ color: "#a89f91", marginBottom: "0.75rem" }}>If you are in the EU or UK, you have the following rights:</p>
            <ul style={{ listStyleType: "disc", paddingLeft: "1.25rem", display: "flex", flexDirection: "column", gap: "0.375rem", color: "#a89f91" }}>
              <li><strong style={{ color: "#f0ebe0" }}>Access</strong> — request a copy of all data we hold about you</li>
              <li><strong style={{ color: "#f0ebe0" }}>Deletion</strong> — permanently delete your account and all data via Account → Delete Account</li>
              <li><strong style={{ color: "#f0ebe0" }}>Portability</strong> — export your metadata in a readable format via the Backup feature</li>
              <li><strong style={{ color: "#f0ebe0" }}>Correction</strong> — edit any document metadata directly inside the app</li>
              <li><strong style={{ color: "#f0ebe0" }}>Restriction</strong> — contact us to restrict how we process your data</li>
              <li><strong style={{ color: "#f0ebe0" }}>Objection</strong> — contact us to object to any specific processing activity</li>
            </ul>
            <p style={{ marginTop: "0.75rem", color: "#a89f91" }}>To exercise any of these rights, email us at the address below. We will respond within 30 days.</p>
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
            We use <strong style={{ color: "#f0ebe0" }}>Supabase</strong> (supabase.com) for authentication and cloud file storage. Supabase is GDPR-compliant and stores data in the EU by default. Their privacy policy is available at supabase.com/privacy. Beyond Supabase, no other third-party services receive your data.
          </Section>

          <Section title="Contact">
            <p style={{ color: "#a89f91" }}>For privacy questions, data requests, or to exercise your rights under GDPR, contact:</p>
            <p style={{ marginTop: "0.5rem" }}>
              <a href="mailto:lorenzo.cardenio1203@gmail.com"
                 style={{ color: AMBER, textDecoration: "none" }}
                 onMouseEnter={e => (e.currentTarget.style.textDecoration = "underline")}
                 onMouseLeave={e => (e.currentTarget.style.textDecoration = "none")}>
                lorenzo.cardenio1203@gmail.com
              </a>
            </p>
            <p style={{ marginTop: "0.5rem", color: "#a89f91" }}>We aim to respond to all privacy-related requests within 30 days.</p>
          </Section>

        </div>
      </main>

      {/* Footer */}
      <footer className="px-6 py-10 text-center text-sm" style={{ borderTop: "1px solid #1e1c18", color: "#82786b" }}>
        © {new Date().getFullYear()} Tresor. All rights reserved.
      </footer>
    </div>
  );
}
