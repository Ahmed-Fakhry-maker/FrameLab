# Decisions for phases 3, 4 and 6

The research behind modules 3.1, 4.1, and 6.1 of the [next plan](NEXT-PLAN.md), checked on official pages on 29 December 2026 unless marked "estimate" or "not confirmed". What was chosen is in the plan, under 3.1.5, 4.1.5, and 6.1.4. Prices and rules change, so check them again before building.

## 3.1 AI writing help

### 3.1.1 Where the model runs

| Option | Cost to FrameLab | For | Against |
| --- | --- | --- | --- |
| **Vercel function with FrameLab's key** (recommended) | See the next table. The function itself fits Vercel's free Hobby plan (1 million calls a month) | Works in every browser, on phones, and in Arabic. Nothing for people to set up | FrameLab pays, so it needs limits. Text leaves the device, so it needs consent |
| People's own API keys | $0 | No bill, no limits | Each person needs a paid developer account (minimum $5 credit), and a secret key would sit in the browser. Few job seekers would do it |
| Model on the device (Chrome's built-in Gemini Nano) | $0 | Text never leaves the device | No Arabic (only English, Spanish, Japanese, German, French). Not on phones. Needs Chrome on a computer with 22 GB free, and more than 4 GB of video memory or 16 GB of memory |

The device model fails 3.3.5 (Arabic) and phones, so it could only ever be an extra.

### 3.1.2 Model

Prices per million tokens, input / output, from the Claude pricing page. Cost is an **estimate** for an average request of 2,000 tokens in and 600 out, thinking included. Arabic can use more tokens. A letter costs about twice the average, a bullet about half.

| Model | Price | 1,000 requests | 10,000 | 100,000 |
| --- | --- | --- | --- | --- |
| Claude Haiku 5.5 (`claude-haiku-5-5`) | $0.10 / $0.50 | $0.50 | $5 | $50 |
| Claude Sonnet 5.6 (`claude-sonnet-5-6`) | $2 / $10 | $10 | $100 | $1,000 |
| Claude Opus 5.6 (`claude-opus-5-6`) | $4 / $20 | $20 | $200 | $2,000 |

As a guide, 100 people making 10 requests each is 1,000 requests.

Recommended: Haiku 5.5 for all three tools, with the model name kept in one setting. **Its quality on CVs has not been tested.** Before release, compare English and Arabic samples from Haiku and Sonnet. If Haiku's Arabic letters are weak, use Sonnet for letters only.

For whoever builds 3.2:
- Haiku 5.5 thinks by default, and thinking counts towards `max_tokens`. Set `effort: "low"` and leave room.
- It can decline a request (`stop_reason: "refusal"`), with no automatic fallback. Show a plain message and keep the person's text.
- New Claude accounts may start with lower rate limits than the published ones.

### 3.1.3 Limits

Vercel KV no longer exists. Its replacement is Upstash Redis, added from Vercel's Marketplace: free up to 500,000 commands a month.

- **Per person:** 20 requests a day, counted by a random ID kept in the browser.
- **Per internet address:** 100 a day, because clearing the browser resets the ID, while a university or mobile network can share one address. Stored only as a scrambled (keyed hash) form that is deleted within two days.
- **Bursts:** Vercel's firewall allows one rate-limit rule on the free plan, with a window of at most 10 minutes. Good against floods, useless for a daily limit.
- **Hard stop on money:** prepaid Claude credit ($5 minimum) with automatic top-up off, plus a monthly spend limit in the Claude Console. When it runs out, AI pauses and everything else works.
- **At the limit, people see:** "You have used today's 20 AI suggestions. They come back tomorrow. Everything else works as usual."

20 requests a day costs about one cent per person per day with Haiku (estimate).

### 3.1.4 Consent and wording

Send only what each button needs. Name, email, phone, address, links and photo are never added to a request: the letter's name and contact lines are filled in on the device.

**Before the first use:**

> **Send this text to get a suggestion?**
> AI writing help sends the text you ask about to FrameLab's server, which passes it to Anthropic, the company that makes the Claude AI model. For a letter, that is your CV's text and the job advert, if you added one. Your name, contact details and photo are not included unless you typed them into that text.
> FrameLab does not keep it. Anthropic deletes it within 30 days, except where its rules or the law require longer, and does not use it to train its models.
> You can turn AI off at any time. FrameLab works fully without it.
> [Turn on AI help] [Not now]

**Privacy page, first paragraph:**

> Your designs stay on your device. FrameLab has no accounts and never sends your projects, pictures, sound, or video to us or to anyone else. There is one exception, which is off until you turn it on: AI writing help.

**Privacy page, new section "AI writing help":**

> AI writing help is off until you turn it on. When you press one of its buttons, FrameLab sends the text that button needs: one bullet, your profile, or, for a letter, the text of your CV and the job advert if you added one. FrameLab never adds your name, contact details, or photo. If you typed them into that text yourself, they are sent with it.
>
> The text goes to our server at Vercel, which passes it to Anthropic, the company that makes the Claude AI model, and returns the suggestion. We do not store or log it. Anthropic deletes it within 30 days, does not use it to train its models, and may keep text longer if its safety systems flag it or the law requires it. See [Anthropic's privacy centre](https://privacy.claude.com).
>
> To limit how often it is used, we keep a random number from your browser and a scrambled form of your IP address with Upstash, for no more than two days.
>
> Turn it off in the editor at any time. Nothing more is sent.

**Landing page (`src/site/pages.ts`):**

| Line | Now | Draft |
| --- | --- | --- |
| 113 | "It is never sent to us or to anyone else." | "It is not sent to us or to anyone else, unless you turn on AI writing help and ask it for a suggestion. Then only the text it needs is sent." |
| 122, 208 | "your CV stays on your device" | "your CV is saved on your device" |
| 127 | "Your CV stays on your device." | "Your CV stays on your device, unless you ask AI for help." |
| 138 | "FrameLab never uploads it. There are no accounts, cookies, or trackers." | "FrameLab never uploads it on its own. AI writing help is off until you turn it on, and then sends only the text you ask about. There are no accounts, cookies, or trackers." |

`src/CvFinish.tsx:61` says a pasted job advert "stays on this device". That stays true only if drafting a letter asks first, so 3.3.3 must not reuse that advert silently.

## 4.1 Keep work across devices

| | 4.1.1 Folder, no account (recommended) | 4.1.2 People's own Google Drive | 4.1.3 FrameLab accounts |
| --- | --- | --- | --- |
| Cost | $0 | $0 | $0 to start, then about $25 a month (Supabase; its free projects pause after a week unused) |
| Privacy | Nothing new reaches FrameLab. The file is readable by anyone who can open the folder | FrameLab sees nothing, but the page must talk to Google | FrameLab holds encrypted CVs, email addresses, and the duty to protect and delete them |
| Browsers | Automatic in Chrome and Edge on a computer. Elsewhere: download and open | All, iPhone included | All, iPhone included |
| Work | Smallest | Medium | Largest |
| By 3 January | Yes | Risky | No |

Corrections to what the plan assumed:
- Google's app-folder permission (`drive.appdata`) is **non-sensitive**, so it doesn't need the long review. It needs only basic "brand" verification, which asks for a home page on a domain you own and have verified. Whether `frame-lab-gold.vercel.app` counts is not confirmed.
- In a browser-only app, Google's sign-in is short-lived and needs a click to renew, so it could not sync quietly in the background. Microsoft's lasts 24 hours.
- It would also need `connect-src` and `script-src` opened to Google in `vercel.json`, and the privacy line "We do not load anything from other websites" changed.
- Chrome on Android now lists the folder picker, but its files there can't be replaced safely in one step (Chromium's own note). Treat Android as download-and-open until tested on a real phone.

### 4.1.4 Hard cases, with a folder

- **Two devices change the same work:** the file carries a version number and the device's ID. Before writing, FrameLab reads the file again. If both sides changed, nothing is overwritten, and it asks: keep this device's, use the folder's, or keep both (the folder's CVs are added as copies). A "conflicted copy" made by OneDrive or Dropbox is left alone.
- **Offline:** work is saved in the browser as today and written to the folder, which the cloud app uploads later. A second device sees it only after both have been online.
- **Permission:** Chrome asks again on a new visit unless the person picks "Allow on every visit" or installs FrameLab. Until then My CVs says sync is paused, with one button.
- **Safari deleting data:** Safari can delete a site's data after seven days of use without a visit. Sync can't run there, so the backup reminder stays, and opening the folder's file restores the work.
- **iPhone Home Screen app:** it has its own storage, apart from Safari's. Same answer: open the file from Files (iCloud Drive or OneDrive).
- **Large projects:** over 200 MB the backup splits into several files. Sync says so and stays off for that project.

## 6.1 Payments

### Findings that change the plan

- **Lemon Squeezy is out.** It takes no new sign-ups and shuts down on 31 March 2027.
- **Vercel's free Hobby plan is for "personal or non-commercial use" only.** Selling anything means Vercel Pro, from $20 a month. Whether a tip link counts is not defined in the terms: ask Vercel's support first.
- **AI is cheap to run** (about $5 for 10,000 requests with Haiku), so charging would cost more in fixed fees than it saves until many people use it.

### 6.1.1 Models

| Model | Needs | Verdict |
| --- | --- | --- |
| **Stay free, with a tip link** (recommended) | A link. No server, webhook, unlock, or refund code | Fits "Free". Income is small and unpredictable |
| One-time upgrade, for example $5 for a higher daily AI limit | Checkout, webhook, license key, refunds, terms | The right paid shape later: nothing to count down, no account |
| AI credits | All of that, plus a stored balance per buyer | Most work. Paddle bans "stored value" and "store credit", so credits might be refused |

### 6.1.2 Providers

| Provider | Fee | Handles tax | Fits FrameLab? |
| --- | --- | --- | --- |
| GitHub Sponsors (tips) | 0% from personal accounts | No | Yes. FrameLab is already on GitHub. Supporters need a GitHub account |
| Ko-fi (tips) | 0% on one-off tips if "standard mode" is off, plus PayPal or Stripe fees | No | Yes, if you have PayPal or Stripe |
| **Paddle** (paid upgrade) | 5% + 50¢, so 75¢ on $5 | Yes | Best later choice. Bans donations. Reviews the site: needs terms, refund, privacy, and pricing pages |
| Stripe Checkout | 2.9% + 30¢ (US cards) | No, it's on you | Only if your country is supported |
| Stripe Managed Payments | 3.5% on top of Stripe's fees | Yes | Businesses in the US, Canada, most of Europe, Australia, Hong Kong, Japan, and Singapore only |
| Polar | 5% + 50¢, +1.5% for cards from outside the US | Yes | Risky: bans donations, and closely reviews both CV tools and AI writing tools |
| Lemon Squeezy | closing | - | No |

### 6.1.3 What a paid upgrade would need

- **Webhook:** one function in `api/` that checks Paddle's signature and issues the license.
- **License, no account:** a signed key sent to the buyer and pasted into FrameLab. The function checks the signature, so no customer database is needed, only a list of refunded keys.
- **Refunds:** Paddle pays them back and tells the webhook, which adds the key to that list. A stated refund period, such as 14 days, goes on the site.
- **Tax:** Paddle collects and pays VAT and sales tax. Your own income tax stays yours, for tips too.
- **Pages:** terms, refund policy, prices, and a privacy section naming Paddle.
- **Fixed cost:** Vercel Pro at $20 a month, about five $5 sales a month after fees just to break even.

## Sources

- Claude: [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [models](https://platform.claude.com/docs/en/models/overview), [rate and spend limits](https://platform.claude.com/docs/en/api/rate-limits), [how long data is kept](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [training](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training)
- Chrome's built-in AI: [requirements](https://developer.chrome.com/docs/ai/get-started)
- Vercel: [Hobby plan](https://vercel.com/docs/plans/hobby), [terms](https://vercel.com/legal/terms), [rate limiting](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting), [Redis](https://vercel.com/docs/redis); [Upstash pricing](https://upstash.com/pricing/redis)
- Folder: [picker support](https://caniuse.com/mdn-api_window_showdirectorypicker), [lasting permission](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api), [Android note](https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c/m/LUOy9WHHBQAJ), [Safari's seven days](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)
- Sign-in: [Google Drive permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [Google verification](https://support.google.com/cloud/answer/13464321), [Google tokens](https://developers.google.com/identity/oauth2/web/guides/use-token-model), [Microsoft tokens](https://learn.microsoft.com/en-us/entra/identity-platform/refresh-tokens), [Supabase pricing](https://supabase.com/pricing)
- Payments: [Lemon Squeezy](https://docs.lemonsqueezy.com/help/getting-started/fees), [Paddle fees](https://www.paddle.com/pricing), [Paddle's banned products](https://www.paddle.com/help/start/intro-to-paddle/what-am-i-not-allowed-to-sell-on-paddle), [Stripe countries](https://stripe.com/global), [Stripe Managed Payments](https://docs.stripe.com/payments/managed-payments/eligibility.md), [Stripe pricing](https://stripe.com/pricing), [Polar fees](https://polar.sh/docs/merchant-of-record/fees), [Polar's rules](https://polar.sh/docs/merchant-of-record/acceptable-use), [GitHub Sponsors](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors), [Ko-fi fees](https://help.ko-fi.com/hc/en-us/articles/360002506494-Does-Ko-fi-take-a-fee)
