# Nord Center · War Room demo

A demo of a personal compute "war room" dashboard — a Mac Studio running local models, earning on a
compute marketplace, plus Hermes agents, cron jobs, connected machines and costs.

**All data is fake** (job names, agents, containers, devices and amounts have been replaced), but the page
is fully live: on load, every timestamp is shifted to *now*, and from then on job heartbeats, running cron
jobs, GPU/CPU load, network traffic and earnings keep moving every 5 seconds.

- Live: https://jkith.github.io/nord-center-demo/ · 中文版：https://jkith.github.io/nord-center-demo/zh/
- Buttons (dismiss, hold-to-stop a job, apply settings) only act on the page — nothing reaches a real machine.
- `demo.js` is an in-browser fake server that takes over the page's `fetch`; `demo-data.js` is the anonymized data.
