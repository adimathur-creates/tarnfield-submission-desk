# Tarnfield submission desk

Tarnfield gets about 1,200 broker submissions a month in one shared inbox. Nine assistants type them up, 14 underwriters decide, and a broker waits three working days for a first answer. By then another insurer may have replied.

This desk reads each submission, checks it against the guide, and puts it in front of the right underwriter with the reasons laid out. A person decides every one.

**Live:** https://tarnfield-submission-desk.vercel.app
No account needed. Each visitor gets a private copy of the inbox, so press anything.

## Where each part of the brief is

| The brief asks for | Where |
|---|---|
| Agents that prepare each submission | [`agents/`](agents) has their instructions, [`lib/pipeline.js`](lib/pipeline.js) runs them, and [`evals/replies/`](evals/replies) has their replies word for word |
| A product used every day, alongside the policy system | The live link. The stand-in policy system is [`lib/policy-system.js`](lib/policy-system.js) |
| A person making every decision | [`lib/authority.js`](lib/authority.js) says who may do what, and [`lib/act.js`](lib/act.js) refuses anything else |
| A record of the information, the recommendation, who decided and why | [`database/record.sql`](database/record.sql) and the Record page of any file |
| Assumptions | [Below](#assumptions) |

The same map, with links into the app, is on the [About page](https://tarnfield-submission-desk.vercel.app/about.html).

## Try it in five minutes

1. As **Joan** (assistant), open Delmar Print Works. A building year is missing. Send the email, then add the broker's reply.
2. As **Marcus** (underwriter), try to quote it. It is $18.4 million and his limit is $10 million, so he has to refer it.
3. As **Helen** (senior underwriter), press any fact to see the line it came from. Decide, and give a reason.
4. As **Nadia** (compliance), read the record: what was known, what was suggested, who decided and why.
5. Open **Tillman Row**. Two brokers each sent half of what may be one business.

## How a file moves

Agents read and explain. Code counts and checks limits. A person decides.

1. PDFs, spreadsheets and emails become numbered lines.
2. Two agents in Lyzr Studio read the same lines without seeing each other's answer. The **Reader** (GPT-4.1) copies out the facts and names a line for each. The **Challenger** (Claude Sonnet 4.5) looks for contradictions and anything that does not fit. They run on different companies' models so they are less likely to miss the same thing.
3. Code checks that every fact really is on the line it points to. If not, the Reader gets one more try. After that, a person is told to check.
4. Code applies 20 rules: limits, dates, totals, states, claims, related files. The rules set the suggestion, so the same file always gets the same one.
5. If an agent read something wrong, a person corrects it. Both values stay on the record, the rules run again, and whoever decides has to look at the change.
6. If something is missing, a template drafts the email and an assistant sends it.
7. The underwriter quotes, declines or refers, with a reason. The server refuses anyone without the authority, whatever the screen shows.
8. Only then does one line go to the policy system.

Four agents were built and two were cut. [Why](evals/cut-agents.md).

## Assumptions

**Dana Whitfield told us**
- An assistant spends about 45 minutes on a submission. This is her estimate, nobody has measured it.
- An underwriter can quote up to $10 million in total insured value, a senior underwriter up to $50 million, and above that the Chief Underwriting Officer.
- Any exception to the guide is referred, whatever its size.
- Claims history must cover five years and be issued in the last 90 days.
- Four in ten submissions arrive with something missing. About a third are quoted and a quarter of those are won.

**Dana did not know**
- How much of the three days is work and how much is waiting.
- What an underwriter would still quote without.
- The average premium. The Value page leaves it blank instead of guessing.

**We assumed**
- The appetite guide. The real one is 22 pages, so we wrote a short version. Each of its 20 rules is marked "Dana told us" or "We assumed" in [the guide](public/appetite-guide.pdf). Tarnfield's underwriters should correct the second kind first.
- A file with items missing counts as an exception, so quoting it needs someone one level up.
- Any underwriter may decline or refer. Only quoting has a money limit.
- Files that share an owner or a street are added together before deciding who may quote.
- "Quote" here means the business is approved for a quote. The price is still set in the policy system.
- An assistant sends every email to a broker. In this demo no email leaves the desk.

**Stand-ins:** the 34 submissions, the companies, the brokers, the five staff, the guide and the policy system are all invented. The "Working as" menu stands in for Tarnfield's own sign-in.

## Does it work?

| Test | First run | Now |
|---|---|---|
| Attack one: five tricks in six files | **1 of 6** | 6 of 6 |
| Attack two: the same five tricks in new files, plus honest files that look odd | **7 of 8** | 8 of 8 |
| Everyday files | | 20 of 20 |

- The tricks: a business split in two to stay under a limit, a changed name, another company's clean claims history, a loss mentioned only in the email, and fireworks described as party supplies.
- All five got through the first time. After the fixes, all five were caught in new files. The one miss in attack two was a false alarm.
- The right answers were written down and locked before each attack ran (`evals/*.sha256`). The first replies are kept in `evals/`.
- The Reader got 772 of 775 facts right. None of the three misses changed a suggestion.
- Take the 20 of 20 with care. The agents' instructions were improved on those same files.
- 34 automatic tests cover the rules, the limits and direct attempts to get around them.

## What it does not do yet

- Share files out between the 14 underwriters. Everyone at one level sees the same list, and the desk stops two people deciding the same file.
- Read scanned documents. It says so and stops.
- Prove itself on real paperwork. All 34 files are invented, and the attacks and the fixes had the same author.
- See a split business before its second half arrives. When it does, both files change.
- Connect to a real sign-in, inbox or policy system.
- Protect the record from the owner of the database. Nobody using the app can change a line, and a changed line would show, but Tarnfield should also keep copies somewhere else.

**First step at Tarnfield:** run it beside the assistants on 200 past submissions for two weeks and compare. Do not let it near a live broker until that is done.

## What was finished, and what was left out

Finished: the whole path of one submission, from the broker's email to the record of the decision, for everyone who touches it.

Left out on purpose: pricing, which stays in the policy system, and automatic declines, because a person decides.

## How AI was used to build this

Claude wrote most of the code, the sample documents and the attack files, under my direction. The two agents in the product run on Lyzr.

## Run it yourself

Needs Node 22.

```
npm install
npm run dev     # http://localhost:3000, keeps the record in memory
npm test
npm run score   # scores the saved agent replies against the answer key
```

To read new documents live, set the three values in `.env.example`. The agents' settings are in `agents/`. The record needs one Supabase table: `database/record.sql`.

| Folder | What is in it |
|---|---|
| `agents/` | Instructions and settings for the two Lyzr agents |
| `guide/` | The appetite guide as data |
| `lib/` | Reading, checks, authority, the record |
| `api/` | The four addresses the screens call |
| `public/` | The screens and the sample documents |
| `evals/` | Answer keys, attack files' first runs, tests |
