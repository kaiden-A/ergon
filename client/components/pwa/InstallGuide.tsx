"use client";

import { useState } from "react";
import {
  Check,
  Download,
  EllipsisVertical,
  MonitorDown,
  Share,
  SquarePlus,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { promptInstall, usePwa } from "@/lib/pwa";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";

interface InstallStep {
  icon: LucideIcon;
  title: string;
  body: string;
}

function stepsFor(pwa: { isIOS: boolean; isAndroid: boolean }): {
  eyebrow: string;
  steps: InstallStep[];
} {
  if (pwa.isIOS) {
    return {
      eyebrow: "On iPhone & iPad",
      steps: [
        {
          icon: Share,
          title: "Tap Share",
          body: "In Safari's toolbar, tap the Share button.",
        },
        {
          icon: SquarePlus,
          title: "Add to Home Screen",
          body: "Scroll the share sheet and tap Add to Home Screen.",
        },
        {
          icon: Check,
          title: "Tap Add",
          body: "ERGON lands on your home screen with its own app icon.",
        },
      ],
    };
  }
  if (pwa.isAndroid) {
    return {
      eyebrow: "On Android",
      steps: [
        {
          icon: EllipsisVertical,
          title: "Open the browser menu",
          body: "Tap the three-dot menu in Chrome or your browser.",
        },
        {
          icon: Download,
          title: "Install app",
          body: "Choose Install app (or Add to Home screen).",
        },
        {
          icon: Check,
          title: "Confirm",
          body: "ERGON appears on your home screen and in your app drawer.",
        },
      ],
    };
  }
  return {
    eyebrow: "On this computer",
    steps: [
      {
        icon: MonitorDown,
        title: "Use the address bar or browser menu",
        body: "In Chrome or Edge, click the install icon in the address bar — or open the browser menu and choose Install ERGON.",
      },
      {
        icon: Check,
        title: "Install",
        body: "Confirm the install. On macOS Safari, use File → Add to Dock instead.",
      },
    ],
  };
}

/** Platform-aware manual install instructions; also confirms when already installed. */
export function InstallGuide({
  className,
  showEyebrow = true,
}: {
  className?: string;
  showEyebrow?: boolean;
}) {
  const pwa = usePwa();

  if (pwa.standalone || pwa.installed) {
    return (
      <div className={cn("flex items-start gap-2.5", className)}>
        <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-mint/15 text-mint">
          <Check className="size-3" aria-hidden="true" />
        </span>
        <p className="text-xs leading-relaxed text-muted">
          <span className="font-medium text-ink">ERGON is installed on this device.</span> Open it
          from your home screen, dock, or app list — it runs in its own window and keeps working
          offline.
        </p>
      </div>
    );
  }

  const { eyebrow, steps } = stepsFor(pwa);

  return (
    <div className={cn("min-w-0", className)}>
      {showEyebrow ? <p className="eyebrow text-mint">{eyebrow}</p> : null}
      <ol className={cn("space-y-3", showEyebrow && "mt-3")}>
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={step.title} className="flex items-start gap-3">
              <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] border border-line bg-tint/[0.045] text-mint">
                <Icon className="size-3.5" aria-hidden="true" />
              </span>
              <span className="min-w-0 pt-0.5">
                <span className="block text-xs font-medium text-ink">
                  {index + 1}. {step.title}
                </span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                  {step.body}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Primary install button backed by the browser's deferred `beforeinstallprompt` event. */
export function InstallActionButton({
  className,
  size = "md",
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [busy, setBusy] = useState(false);

  const install = async () => {
    setBusy(true);
    const outcome = await promptInstall();
    setBusy(false);
    if (outcome === "accepted") {
      toast.success("ERGON is being installed. Look for its icon on your home screen.");
    } else if (outcome === "dismissed") {
      toast.message("Install cancelled. You can add it any time from here.");
    }
  };

  return (
    <Button
      variant="primary"
      size={size}
      onClick={install}
      disabled={busy}
      className={className}
    >
      <Download aria-hidden="true" />
      {busy ? "Opening install…" : "Install ERGON"}
    </Button>
  );
}
