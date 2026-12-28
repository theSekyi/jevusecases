import { describe, expect, test } from "vitest";
import { DIRECT_SOURCE, INTERNAL_SOURCE, isAutomatedClient, visitSource } from "../visitorRules";

describe("visitSource", () => {
  const url = (query = "") => new URL(`https://www.jevusecases.com/p/jev-guard${query}`);

  test("keeps a short ref tag, lowercased", () => {
    expect(visitSource(url("?ref=X-Post-1"), null)).toEqual({ ref: "x-post-1", referrerHost: DIRECT_SOURCE });
  });

  test("drops a ref tag that is too long or has other characters", () => {
    expect(visitSource(url(`?ref=${"a".repeat(41)}`), null).ref).toBeNull();
    expect(visitSource(url("?ref=<script>"), null).ref).toBeNull();
    expect(visitSource(url("?ref=a%20b"), null).ref).toBeNull();
  });

  test("keeps only the host of the referrer, never its path or query", () => {
    expect(visitSource(url(), "https://t.co/AbC123?amp=1").referrerHost).toBe("t.co");
    expect(visitSource(url(), "https://Mail.Example.com:8443/inbox/secret-id?token=abc#frag").referrerHost).toBe("mail.example.com");
  });

  test("marks a click from our own site as internal, so it can't be mistaken for an arrival", () => {
    expect(visitSource(url(), "https://www.jevusecases.com/").referrerHost).toBe(INTERNAL_SOURCE);
    expect(visitSource(url(), "https://jevusecases.com/p/x").referrerHost).toBe(INTERNAL_SOURCE);
    expect(visitSource(url(), "http://localhost:3000/").referrerHost).toBe(INTERNAL_SOURCE);
  });

  test("marks no referrer, and a malformed one, as direct", () => {
    expect(visitSource(url(), null).referrerHost).toBe(DIRECT_SOURCE);
    expect(visitSource(url(), "").referrerHost).toBe(DIRECT_SOURCE);
    expect(visitSource(url(), "not a url").referrerHost).toBe(DIRECT_SOURCE);
  });

  test("a crafted Referer can't pose as one of the markers, or as anything that isn't a hostname", () => {
    for (const referer of ["https://(internal)/", "https://(direct)/", "https://[::1]/", "https://exa$mple.com/", "https://-bad.com/"]) {
      expect(visitSource(url(), referer).referrerHost, referer).toBe(DIRECT_SOURCE);
    }
    expect(visitSource(url(), "https://1.2.3.4/x").referrerHost).toBe("1.2.3.4");
    expect(visitSource(url(), "https://xn--bcher-kva.example/").referrerHost).toBe("xn--bcher-kva.example");
  });

  test("a trailing dot on a host is the same host: our own is internal, another site keeps its name", () => {
    expect(visitSource(url(), "https://www.jevusecases.com./").referrerHost).toBe(INTERNAL_SOURCE);
    expect(visitSource(url(), "https://t.co./x").referrerHost).toBe("t.co");
  });

  test("accepts a hostname with an underscore, which real hosts have", () => {
    expect(visitSource(url(), "https://my_app.example.com/").referrerHost).toBe("my_app.example.com");
  });

  test("a click from the host this request was served on is internal, whatever that host is", () => {
    const preview = new URL("https://jevusecases-git-feature-team.vercel.app/p/x");

    expect(visitSource(preview, "https://jevusecases-git-feature-team.vercel.app/").referrerHost).toBe(INTERNAL_SOURCE);
    expect(visitSource(new URL("http://192.168.1.20:3000/"), "http://192.168.1.20:3000/submit").referrerHost).toBe(INTERNAL_SOURCE);
    expect(visitSource(preview, "https://other-preview.vercel.app/").referrerHost).toBe("other-preview.vercel.app");
  });

  test("names an Android app by its package, and treats other schemes as no referrer", () => {
    expect(visitSource(url(), "android-app://com.google.android.gm/").referrerHost).toBe("com.google.android.gm");
    expect(visitSource(url(), "ftp://files.example.com/").referrerHost).toBe(DIRECT_SOURCE);
    expect(visitSource(url(), "file:///Users/someone/page.html").referrerHost).toBe(DIRECT_SOURCE);
    expect(visitSource(url(), "javascript:alert(1)").referrerHost).toBe(DIRECT_SOURCE);
  });

  test("a lookalike of our own domain is a real external site, not internal", () => {
    expect(visitSource(url(), "https://jevusecases.com.evil.example/").referrerHost).toBe("jevusecases.com.evil.example");
    expect(visitSource(url(), "https://notjevusecases.com/").referrerHost).toBe("notjevusecases.com");
  });

  test("drops an absurdly long hostname instead of storing it", () => {
    expect(visitSource(url(), `https://${"a".repeat(300)}.com/`).referrerHost).toBe(DIRECT_SOURCE);
  });
});

describe("isAutomatedClient", () => {
  test("recognises link-preview builders, search-engine crawlers, SEO and AI crawlers, and scripts", () => {
    for (const agent of [
      "Twitterbot/1.0",
      "Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)",
      "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
      "WhatsApp/2.23.20.0 A",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)",
      "Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)",
      "Mozilla/5.0 (compatible; SemrushBot/7~bl; +http://www.semrush.com/bot.html)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.1; +https://openai.com/gptbot)",
      "Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)",
      "Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)",
      "Mozilla/5.0 (compatible; Baiduspider/2.0; +http://www.baidu.com/search/spider.html)",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0.0.0 Safari/537.36",
      "curl/8.4.0",
      "python-requests/2.31.0",
      "Go-http-client/2.0",
      "Mozilla/5.0 (compatible; ChatGPT-User/1.0; +https://openai.com/bot)",
      "Mozilla/5.0 (compatible; Perplexity-User/1.0; +https://perplexity.ai/perplexity-user)",
      "Bluesky Cardyb/1.1",
      "Iframely/1.3.1 (+https://iframely.com/docs/about)",
      "http.rb/5.1.1 (Mastodon/4.2.1; +https://mastodon.example/)",
      "TelegramBot (like TwitterBot)",
    ]) {
      expect(isAutomatedClient(agent), agent).toBe(true);
    }
  });

  test("leaves real browsers alone, on every platform", () => {
    for (const agent of [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0",
      "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 9; CUBOT X19) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; CUBOT_X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0",
      "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 Telegram-Android/10.3.2",
      "Mozilla/5.0 (Linux; Android 13; SM-G991B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.0;]",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Line/13.19.0",
      "Mozilla/5.0 (Linux; Android 12; Redmi Note 11) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0.44",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15 Abbott-Labs-Portal",
    ]) {
      expect(isAutomatedClient(agent), agent).toBe(false);
    }
  });

  test("treats a missing user agent as a person, since real requests can lack one", () => {
    expect(isAutomatedClient(null)).toBe(false);
    expect(isAutomatedClient(undefined)).toBe(false);
    expect(isAutomatedClient("")).toBe(false);
  });
});
