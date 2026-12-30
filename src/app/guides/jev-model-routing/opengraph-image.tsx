import { routingTitle } from "@/lib/routingGuide";
import { SHARE_CARD_SIZE, shareCard } from "@/lib/shareCard";

export const alt = routingTitle;
export const dynamic = "force-static";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard({
    eyebrow: "Routing guide",
    title: routingTitle,
    body: "Two requests, 36 characters each. Which one needs the stronger model?",
    footerRight: "jevusecases.com",
  });
}

