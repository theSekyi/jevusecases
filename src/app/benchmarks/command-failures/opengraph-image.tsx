import { benchmarkTitle } from "@/lib/commandBenchmark";
import { SHARE_CARD_SIZE, shareCard } from "@/lib/shareCard";

export const alt = benchmarkTitle;
export const dynamic = "force-static";
export const size = SHARE_CARD_SIZE;
export const contentType = "image/png";

export default function Image() {
  return shareCard({
    eyebrow: "Command benchmark",
    title: benchmarkTitle,
    body: "Jev 1.16 missed 16 failures in 400 synthetic cases. One was a download that stopped after 17 bytes.",
    footerRight: "jevusecases.com",
  });
}
