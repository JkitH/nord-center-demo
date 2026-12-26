# Nord Center · War Room demo

A demo of a personal compute "war room" dashboard — a Mac Studio running local models, earning on a
compute marketplace, plus Hermes agents, cron jobs, connected machines and costs.

- Live: https://jkith.github.io/nord-center-demo/ · 中文版：https://jkith.github.io/nord-center-demo/zh/

## What to look at

- **A 3D core where every part is a number.** Ticks are cron jobs, dots are agents, arcs are the last patrol,
  GPU and memory, the rings are messages and daily usage. Hover for a short reading; click to enlarge it
  and open the details behind each part.
- **Colour shows how smoothly jobs run.** Silver is fine, dark red has failed, dark gold was rerun today.
  While a job is being fixed its whole line breathes and fast dots shoot from the core to that job.
- **Sppot, the agent that runs the page.** It patrols every minute. When a cron job fails, Sppot looks up why,
  reruns it (or stops it, or hands it to another agent), then reports back on the page. Repairs are simulated
  here: the first one starts about five seconds after you open the page and takes about a minute.
- **Knowledge web.** Notes as a star map: folders sit together, real links are bright, similar titles are faint.
- **Compute Exchange.** The second tab: jobs, earnings and the models being hosted.

## How the demo works

**The data is fake.** Job names, agents, containers, notes and amounts have been replaced or made up; usage
numbers start from an anonymized snapshot. The page itself is fully live: on load every timestamp is shifted
to *now*, and from then on job heartbeats, running cron jobs, GPU/CPU load, network traffic and earnings keep
moving every 5 seconds, all simulated in the browser.

- Buttons (dismiss, rerun, stop a job, apply settings) only act on the page — nothing reaches a real machine.
- `demo.js` is an in-browser fake server that takes over the page's `fetch`; `demo-data.js` is the anonymized data.
- No build step and no external requests: open `index.html` from any static host.
