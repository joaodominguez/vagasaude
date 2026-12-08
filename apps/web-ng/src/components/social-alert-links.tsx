import { SocialIcon, TELEGRAM_URL, WHATSAPP_URL } from "@/components/social-links";

/**
 * "Follow on Telegram" / "WhatsApp": channels with the daily jobs (next to the alerts).
 * Part of the alert signup UI: renders nothing unless `enabled` is true. Parents pass
 * `enabled={alertsEnabled()}` (src/lib/feature-flags.ts); the default is off.
 */
export function SocialAlertLinks({
  className = "",
  onDark = false,
  enabled = false,
}: {
  className?: string;
  onDark?: boolean;
  enabled?: boolean;
}) {
  if (!enabled) return null;
  const links = [
    { name: "Telegram" as const, url: TELEGRAM_URL, label: onDark ? "Daily jobs on Telegram" : "Follow on Telegram" },
    { name: "WhatsApp" as const, url: WHATSAPP_URL, label: "and on WhatsApp" },
  ].filter((l) => l.url);
  if (links.length === 0) return null;
  return (
    <div className={`social-alert-links ${onDark ? "on-dark" : ""} ${className}`}>
      {links.map((l) => (
        <a key={l.name} href={l.url} target="_blank" rel="noopener">
          <SocialIcon name={l.name} className="h-[18px] w-[18px]" />
          {l.label}
        </a>
      ))}
    </div>
  );
}
