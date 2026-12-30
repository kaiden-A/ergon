"use client";

import { Check } from "lucide-react";
import { BrandMark } from "@/components/shell/Brand";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { InstallActionButton, InstallGuide } from "@/components/pwa/InstallGuide";
import { usePwa } from "@/lib/pwa";

const BENEFITS = [
  "Opens full-screen from your home screen",
  "Works offline after the first visit",
  "Keeps your saved workspace on this device",
];

export function InstallDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const pwa = usePwa();
  const installed = pwa.standalone || pwa.installed;
  const canInstall = pwa.canInstall && !installed;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader
          eyebrow="Install app"
          title="Keep ERGON a tap away."
          description="Add ERGON to your home screen or desktop. It installs straight from your browser and opens like a native app."
        />

        <div className="mt-5 flex items-center gap-3.5 rounded-2xl border border-line bg-tint/[0.03] px-4 py-3.5">
          <BrandMark size={42} />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[12px] font-semibold tracking-[0.2em] text-ink">ERGON</p>
            <p className="mt-1 truncate text-[11.5px] text-muted">
              Own the journey. Deliver together.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-line bg-tint/[0.04] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
            {installed ? "Installed" : "No app store"}
          </span>
        </div>

        {installed ? (
          <div className="mt-5 rounded-2xl border border-mint/20 bg-mint/[0.05] p-4">
            <InstallGuide showEyebrow={false} />
          </div>
        ) : canInstall ? (
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <InstallActionButton />
            <p className="text-[11.5px] leading-relaxed text-muted">
              Your browser asks you to confirm. No store account needed.
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-line bg-tint/[0.03] p-4">
            <InstallGuide />
          </div>
        )}

        <ul className="mt-5 grid gap-2 sm:grid-cols-3">
          {BENEFITS.map((benefit) => (
            <li key={benefit} className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
              <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
              <span>{benefit}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex justify-end border-t border-line pt-4">
          <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
