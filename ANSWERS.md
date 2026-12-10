# Answers

- **Name:** TODO (you): add your name
- **Email** (the one you applied with): TODO (you): add your email
- **Phone** (optional):

A few sentences each is plenty.

## 1. What did you need to research, and how did you do it?

I needed to learn how shops charge. I searched the web and read fabricator and quoting-guide pages. I wrote each finding, with a source link, in research-notes.txt.

What I learned:
- Shops charge per square foot of finished top. The rate includes stone, a standard edge, seams, install and usually one sink cutout.
- Shops measure an L or U as rectangles, count the shared corner once, charge the full area with no sink deduction, and round up.
- Only exposed edges cost extra. A side against a wall costs nothing.
- Extra cutouts, radius corners and clipped corners are separate lines. Shops set a minimum job charge.
- Slabs are about 120 by 55 inches. Longer runs and L or U shapes need seams.

Main sources:
- https://www.stonify.io/resources/industry-knowledge/countertop-cost-overview
- https://www.stonify.io/resources/industry-knowledge/pricing-add-ons
- https://www.stonify.io/resources/industry-knowledge/seams
- https://www.caesarstoneus.com/?p=42379
- https://angi.com/articles/how-much-do-quartz-countertops-cost.htm

The first four sources come from a quoting-software vendor. Angi and Fixr match their ranges. Treat every number as a range.

## 2. How did you decide what to charge for, and how?

I charge for what a quote line shows on a real shop quote: material area, exposed edge length, extra cutouts, corner work and a minimum. design-notes.txt lists the rules.

- Area uses the polygon area, rounded up to whole square feet. The material rate is the installed rate per square foot, so seams and the standard edge are inside it.
- Edges bill per linear foot of exposed side by profile. Wall sides and eased edges cost nothing extra.
- The first sink cutout is free. A second sink, a cooktop and extra faucet holes cost money. A farmhouse sink pays an upcharge even as the first sink.
- Radius corners work on outside corners only. Clips work on inside corners only. The app blocks other choices.
- Seams are counted and shown. They are not charged because the rate includes them. A run longer than a slab adds a warning.
- Each rate is the midpoint of a researched range. All rates sit in one file, Rates.cs, with a source tag.

A counter is one closed polygon. Rectangle, L and U are templates. Angles and freehand shapes can reuse the same model later.

## 3. How did you use AI? Where did it help, and how did you lead it?

I used Claude for the whole project. I led it in steps.

- I asked for a plan first and for no code. I approved a 4-hour budget, then approved each step before Claude started it.
- Claude did the web research. It wrote the findings and the price rules down before any code.
- I chose to put the price function in the backend so the API is the single source of truth.
- Claude wrote the tests and the pricing code, the drawing editor and the save and load flow. It checked the pricing and geometry with scripts and with deliberate bug injection.
- Claude found and changed one rule from the plan: a farmhouse sink as the first sink would have cost zero extra, which the research contradicts.
- Claude could not run the real test suite, the database migration or a browser in its sandbox. It told me so instead of claiming the work passed.

TODO (you): add what you checked yourself, what you changed and what you rejected. Reviewers will ask.

## 4. What would you ask an industry expert to check or improve this?

- Does your shop charge by finished area or by slabs used?
- Is the first sink cutout in your base rate?
- Which edge profile is your default and free?
- How do you count and price seams on an L or U?
- What is your minimum job charge?
- How do you price inside corners on decorative edges?
- Are my rates for each material and edge close to your price list?

## 5. What did you leave out, and what would you work on next?

Left out:
- Angled legs, bumpouts and freehand shapes. The polygon model holds them. The editor has no tool for them yet.
- Backsplash, waterfall edges, tear-out, plumbing, tax and trip charges.
- Slab layout and waste. The installed rate holds waste. A waste factor matters once angled shapes exist.
- A price column on the jobs list.
- The backend does not check that a cutout sits inside the counter. The drawing enforces this.

Next:
- Test the rates with a real shop.
- Add a slab-layout view for seams and waste.
- Add angled legs and bumpouts.
- Store the quoted total with each job.

## How to run it

Needs .NET SDK 8 or newer and Node 20.19+ or 22.12+. Or use Docker.

With Docker, from the project folder:

```
docker compose up --build
```

Without Docker, in two terminals from the project folder:

```
cd backend/CounterQuote.Api
dotnet run
```

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

Run the backend tests from the backend folder with `dotnet test`.

## What we should know to evaluate it

Try first:
1. Open a sample job from the jobs list.
2. Pick the L shape. Change a size. Watch the price change.
3. Click the front side and choose Ogee. Click an outside corner and choose Radius.
4. Add an Undermount sink. Drag it. Try to drag it into the notch of the L.
5. Click Save. Reload the page.

Features you might miss:
- Arrow keys move a selected cutout. Shift gives bigger steps.
- "Use for all sides not on a wall" sets one edge on every exposed side.
- Each price line shows quantity times rate.
- research-notes.txt and design-notes.txt hold the research and the rules.

Known problems:
- The rates are midpoints of ranges from public sources. They are not a real shop's prices.
- The seam count is an estimate.
- I wrote the database migration by hand because the NuGet tool was not available while I built this. Run `dotnet test`. If a test about pending model changes fails, delete the AddCounterJson migration files and run `dotnet ef migrations add AddCounterJson`.
- Dragging works with a mouse and pointer. I did not test a touch screen.

## Screenshots

TODO (you): run the app, take 2 or 3 screenshots, add them to a screenshots folder and list them here. Suggested: the L shape with a sink and the price panel, the edge inspector, the jobs list.
