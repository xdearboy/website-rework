---
title: I checked whether Prom++ really uses 7.8x less memory
excerpt: Prometheus ate too much memory for my workload, so I found Prom++ and compared them on my own stand. I got 4.4x
---
# I checked whether Prom++ really uses 7.8x less memory

Prometheus used too much memory for my workload, and I went looking for a replacement. I found Deckhouse Prom++, a Prometheus fork with part of the code rewritten in C++. Flant claims [a 7.8x memory saving](https://habr.com/ru/companies/flant/articles/878282/), but the numbers come from their own data. I decided to check on mine.

At 500,000 active series:

- resident memory: Prom++ 0.8.15 took 255 MiB, Prometheus 3.15.0 took 1.11 GiB, 2.55.1 took 1.09 GiB
- 3.8 times less CPU while ingesting
- queries 24% faster with 16 clients
- disk usage is almost the same

These are medians of 12 runs over two days. Memory came out 4.4x, not 7.8x. More on why below.

Claude helped me a little with the stand. Every number comes from artifacts in the repository, so you can recheck them.

![comparison with Prometheus 3.15.0](https://raw.githubusercontent.com/xdearboy/prompp-vs-prometheus/main/assets/habr/summary.png)

## How I measured

One k3s node (AMD EPYC 7713, 8 cores, 15.6 GiB). The engines run one at a time, a single replica each, limited to 2 cores and 6 GiB, data on `emptyDir`, everything wiped between engines. I compared three versions: Prom++ 0.8.15, Prometheus 3.15.0 and 2.55.1, the version Prom++ forked from.

Data goes in through remote write. A generator with a fixed seed ramps the series count in steps up to 50k, 200k and 500k at a 15 second interval. Each engine gets 27.4 million samples, and every one of them gets exactly the same bytes. Then 38 PromQL queries run with 1, 4 and 16 clients, and each result is folded into a sha256 to compare the answers.

[A VK Cloud write-up](https://habr.com/ru/companies/vktech/articles/1068798/) showed that the cost of storing a sample depends heavily on the metric profile. Mine is synthetic with short labels, so the numbers may not fit your data.

## Where I almost got it wrong

The first run looked too good, which made me suspicious. I opened the raw data and saw that my querybench ran every query exactly once, so every p50 and p99 was a single measurement. Now a query repeats until it has a minimum number of samples.

Then Go. In the docs I confidently wrote that Prom++ sets `GOMEMLIMIT` itself, but the source says otherwise: in Prom++ and 2.55.1 the auto adjustment is behind separate flags, while 3.x does it by default. That meant 3.x limited its own heap while Prom++ ran with no limit. Now all three get `GOMEMLIMIT=5529MiB` and `GOMAXPROCS=2` set by hand.

There were smaller things too: the load pod was OOM killed on the query with 500k series, and one run vanished because the script deleted the data before I copied it. All fixed, details are in the repo.

## Results

At 500k series:

- resident memory: 255 MiB against 1.11 GiB for 3.15 and 1.09 GiB for 2.55.1
- cgroup working set: 176 MiB against 1.06 GiB and 1.03 GiB
- CPU while ingesting: 0.05 cores against 0.19 and 0.23
- data directory: 281 MiB against 303 MiB for both

The fastest and the slowest run differ by less than 8%, except the Prom++ working set (12%). On smaller steps the gap is more modest: at 50k series it is 104 MiB against 185 for 3.15 and 168 for 2.55.1, at 200k it is 159 against 482 and 439. Disk barely differs, since sample compression is the same everywhere.

![resident memory during ingestion](https://raw.githubusercontent.com/xdearboy/prompp-vs-prometheus/main/assets/habr/rss-timeline.png)

Prometheus memory grows in steps and jumps around noticeably, Prom++ draws an even sawtooth with a small amplitude. Possibly because most of its data sits outside the Go heap, but I did not verify that.

Queries, geometric mean of the medians over all 38:

- 1 client: 298 ms for Prom++, 348 for 3.15, 345 for 2.55.1
- 4 clients: 682 ms, 828, 839
- 16 clients: 2.53 s, 3.35, 3.46

Prom++ is 14% faster with one client and 24% faster with sixteen. The heaviest query, `range_quantile`, takes 4.5 seconds against 5.0. A couple of queries are slightly slower: `quantile_over_time` (639 ms against 592 for 3.15) and `regex_name` (826 against 781).

![query latency at different concurrency](https://raw.githubusercontent.com/xdearboy/prompp-vs-prometheus/main/assets/habr/latency-scaling.png)

## Five queries with different answers

33 of 38 queries returned byte for byte identical results on all three engines. The other five (`alerting_shape`, `double_subquery`, `range_quantile`, `range_sum_rate` and `recording_rule_shape`) split like this: Prom++ matched Prometheus 3.15 and 2.55.1 answered differently. That is odd, since Prom++ is a fork of exactly 2.55.1.

All five use `rate` or `_over_time` over a range, and in Prometheus 3.0 the `[5m]` range became left open: a sample exactly on the left edge of the window no longer counts. In `promql/engine.go` 2.55.1 has `floats[drop].T < mint`, 3.x and Prom++ 0.8.15 already have `<=`. My synthetic samples sit exactly on window edges, so 2.55.1 sees one more sample.

If you move from 2.x to Prom++, alerts with `rate` may behave slightly differently at window edges. On real data samples rarely land exactly on an edge, but it is worth knowing.

## Why 4.4 and not 7.8

I cannot name the main reason for sure. Most likely it is the data: Flant measured on telemetry from real clusters with long labels, and the Prom++ advantage grows with them, while my generator makes short labels. Also they used Prometheus 2.53, and I aligned `GOMEMLIMIT` and `GOMAXPROCS`, and with different Go settings the gap looks different.

## What is left out

One node and one replica, steps of a few minutes, synthetic data and a shared node with control plane components (which is why the runs are spread across the time of day). Prom++ has its own WAL format while Prometheus uses snappy compression by default, so I compared what you get out of the box. `GOMEMLIMIT` does not cover the C++ memory Prom++ takes through jemalloc. I did not measure replication, long term storage or Thanos.

## Repeat it yourself

Stand code: [xdearboy/prompp-vs-prometheus](https://github.com/xdearboy/prompp-vs-prometheus), load code is separate: [xdearboy/prom-loadgen](https://github.com/xdearboy/prom-loadgen). One run takes about two and a half hours:

```bash
export BENCH_NODE=<node>
scripts/node-overlay.sh
scripts/harness.sh
scripts/run.sh
```

The series of 12 runs can be started from a pod inside the cluster (`scripts/runner.sh`). If you plan to move off Prometheus, run the stand on your own metrics and check alerts with `rate` over a range.
