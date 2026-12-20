# HalfSecond

Film a school gate and find every near-miss between people and vehicles, plus what to fix first.
It runs in a phone or laptop browser. The video never leaves the device, and it works offline after the first use.

**Try it: https://saharshkumar7.github.io/halfsecond/**

## Run it

    npm install
    npm run build
    npm run preview

Then open http://localhost:5198. Use `npm run dev` while editing and `npm test` for the accuracy tests.
Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/pages.yml`.

## How it works

1. **See**: YOLOX (Apache-2.0, trained on COCO) finds people, cycles, two-wheelers, cars, buses and trucks. `src/vision`
2. **Follow**: a ByteTrack-style tracker links them from picture to picture. `src/core/tracker.ts`
3. **Measure**: people's heights reveal the camera's height and tilt, which turns pixels into metres. `src/core/calibrate.ts`
4. **Judge**: for each person and vehicle it finds the smallest time gap between the two using the same spot
   (post-encroachment time). Under 3 s is a near-miss; under 1.5 s at speed is dangerous. `src/core/nearmiss.ts`
5. **Advise**: fixes are chosen from what was seen. `src/core/fixes.ts`

Score = 100 x exp(-w / 25), where w is near-misses per 100 people and dangerous ones count three times.
This formula is our own and has not been checked against crash records.
No score is given below 10 people or 1 minute.

## Made for repeat use

- **X-ray mode**: shows the engine's working while it runs: a 1 metre grid on the road, each vehicle's speed and path, the gap expected between a person and a vehicle, and what each step is doing. On for the example, optional when filming.
- **Review**: a person answers yes or no to each near-miss and adds any the app missed. The score updates and the tally goes in the report.
- **Gate history**: named places keep their scores over time. Log a change, such as a speed breaker, and compare before and after.
- **Slower traffic**: shows the stopping distance at a lower speed (1.5 s to react, then 7 m/s2 on a dry road). It does not predict near-misses avoided.
- **PDF report and CSV**: a two-page report to print or save, and the numbers for a spreadsheet.
- **School or workplace**: advice changes for factory gates at shift change.
- **Phone moved**: the app warns while filming and marks the result as less certain.

Checks are stored only on the device. Clearing browser data deletes them, so download the CSV to keep a copy.

## What has and has not been tested

- Simulated gates with known answers: see `npm test` for the current figures. The simulation shares the app's
  assumptions about vehicle sizes, so real footage will be harder.
- Two real clips from Intel's `sample-videos` (not included here; put them in `samples/`): detection, live filming and offline use work.
- **Not yet tested**: a real school gate, Indian traffic, auto-rickshaws, real phones, or accuracy against a hand count.
- Filming from straight above does not work; the model was not trained on that angle.

Third-party credits are in [THIRD_PARTY.md](public/THIRD_PARTY.md).

## Sources

- CAA, *Near-Misses at School Crosswalks in Canada*: the 56% (zebra) and 67% (signs) figures.
