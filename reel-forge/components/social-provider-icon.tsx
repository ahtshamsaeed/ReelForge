import { FaDiscord } from "react-icons/fa6";
import { FcGoogle } from "react-icons/fc";
import { siTiktok } from "simple-icons";

type SocialProvider = "Google" | "TikTok" | "Discord";

export function SocialProviderIcon({ provider }: { provider: SocialProvider }) {
  if (provider === "Google") {
    return <FcGoogle className="social-brand-icon social-brand-icon-google" aria-hidden="true" focusable="false" />;
  }

  if (provider === "Discord") {
    return <FaDiscord className="social-brand-icon social-brand-icon-discord" color="#5865F2" aria-hidden="true" focusable="false" />;
  }

  return <svg className="social-brand-icon social-brand-icon-tiktok" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d={siTiktok.path} fill="#25F4EE" transform="translate(-0.65 0.55)" />
    <path d={siTiktok.path} fill="#FE2C55" transform="translate(0.65 -0.55)" />
    <path d={siTiktok.path} fill="#FFFFFF" />
  </svg>;
}
