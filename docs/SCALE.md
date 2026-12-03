# A million records

What `verity-lume` does with a million records, measured on the machine
Verity's own benchmarks were (an Apple Silicon MacBook, PostgreSQL 16 in
Docker, its settings as they come), and how to measure it again.

## The data

Verity's `test_100k.csv` — 100,000 records, the same people from several
sources with the faults sources have — copied ten times by `scale.lume`.
Each copy is a population of its own: born two years and some days after
the one before, living at another number of the same street, with ids of
its own, so each copy keeps the file's duplicates and no record of one copy
is anyone in another. Each record has an SSN made up as `fixture.lume`
makes one, and one in ten the faults it gives.

```sh
lume run -- scale ../verity/test_100k.csv 10 data/people_1m.csv   # 72 s
lume run -- load data/people_1m.csv
```

One way the copies are kinder than a real million people: a key's group of
records — everyone with one first name and birth date — is as large as in
100,000 records, not ten times as likely to hold a stranger.

## Loading a million records afresh

`load` reads the file a row at a time (`csv.each`), normalizes each record,
files it under its block keys, judges every pair that shares a key by
Verity's rules, joins what may be merged into master records, and keeps it
all. Each step is logged with how long it took and the memory the program
holds after it:

| step | seconds | memory after |
|---|---:|---:|
| the file read and normalized | 6.9 | 0.57 GB |
| 3,295,650 block keys kept | 5.2 | 0.57 GB |
| 1,045,406 pairs found (SQL) and judged by the rules as they arrive: 987,310 matched | 9.8 | 0.76 GB |
| master records planned: 471,560 | 0.8 | 0.93 GB |
| golden records made, masters and records kept | 9.4 | 0.95 GB |
| indexes and keys made | 8.2 | 0.95 GB |
| **all of it** | **40** | **0.97 GB at most** |

The first run took **119 s and 3.2 GB**. What the scale test found, and
changed:

- **Indexes and foreign keys are made last.** Kept up a row at a time, the
  block table's index and key took 51 s of the 3.3 million rows' load;
  made once over the loaded table, 7.7 s for every index and key there is.
- **A record is written once.** Each record went in, then had its master
  set by an `UPDATE` of a million rows (39 s); the masters are now worked
  out first, and each record goes in with its own.
- **What is loaded is not held whole.** The pairs are read as they arrive
  (`Db.each`), and a chain handed to `db.copy` is walked as it is sent —
  Lume had worked out every row of it first, and `flat_map` always made a
  list, two compiler faults this found (fixed in Lume's milestones 156 and
  157). The 3.3 million block keys now take 4 MB on the way in.
- **Each record is held once**, found by its place rather than copied into
  a map beside the list.
- **A record is known by its place, not its id.** The load then took 1.9 to
  2.0 GB, most of it ids copied as text into the pairs, the matches and the
  plan. A pair is judged as it arrives and a match keeps two numbers; a
  master's golden record is made as it is sent. Half the memory, the same
  masters, reviews and history, and 40 s where it was 44 s.

## A file into a million records

A batch — an upload, or `lume run -- batch <file> <source>` — checks each
row, then keeps it as any one record is kept: scored against the records it
shares a key with, merged as a load merges, or a master of its own, each in a
transaction of its own. Into the million records above, a file of 10,000 records of
people already there, from a new source:

```sh
lume run -- batch data/delta_10k.csv HOSP
batch 1, done: 10000 rows in 31.3 s, 319 a second: 9600 merged, 0 new masters, 400 for review, 0 kept out
```

At first it was 178 a second. The postgres package prepared every
statement each time it ran, and planning a query took longer than running
it; it keeps them now, one table of them a connection.

The rows of Verity's own data have ZIPs of three or four digits — the
leading zeros a spreadsheet drops. The batch first held each in quarantine;
Verity keeps such a ZIP as no ZIP, and so does this now.

## Beside Verity

Verity's numbers, from its `docs/09_benchmarks.md` on the same kind of
machine, are not the same work, so set side by side with care:

| | Verity (Rust, SQL) | verity-lume (Lume) |
|---|---|---|
| a million records loaded afresh | 361.5 s: normalized in SQL (135.6 s), block keys (102.5 s), candidate pairs (92.0 s) — a CIL file of 2 million rows to a million records, and no clustering | 40 s: read, normalized, keyed, pairs found and scored, masters made and kept |
| clustering in memory | 549,000 records a second (38,930 records) | the plan of 471,560 masters from 987,310 matches in 0.8 s |
| a delta, a row at a time | 24 records a second, which its own page calls stale, before its batched candidate fetch; its projection for a million a day is ~45 minutes, ~370 a second | 319 a second into a million records, each row its own transaction |

Verity's own load does more than this one in SQL — it normalizes with
regular expressions in PostgreSQL, keeps provenance and a merge history — and
is built for 200 million rows on a large server. This one holds what it
loads in memory, which a million records fit in (1 GB); a hundred
million would not, and would want the pairs found and scored a part at a
time.
