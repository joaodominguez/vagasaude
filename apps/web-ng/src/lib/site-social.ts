import { SOCIAL } from "@/components/social-links";
import { getCmsSettings, safeHttpsUrl } from "@/lib/cms-settings";

/** Social del sito: URL del CMS quando c'è (https valido), altrimenti quello del codice (components/social-links.tsx). */
export type SocialLink = { name: (typeof SOCIAL)[number]["name"]; url: string };

const CMS_KEY = { Telegram: "telegram", WhatsApp: "whatsapp", Instagram: "instagram", Facebook: "facebook" } as const;

export async function getSocialLinks(): Promise<SocialLink[]> {
  const social = (await getCmsSettings())?.social ?? null;
  return SOCIAL.map((s) => ({ name: s.name, url: safeHttpsUrl(social?.[CMS_KEY[s.name]]) ?? s.url }));
}
