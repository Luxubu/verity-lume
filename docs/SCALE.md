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

### Trimmed: 56 s to 46 s

Measured later, on a slower machine, where the same load took 54 to 57
seconds: three loads of the old program and three of the new, taken in
turn, the same verdicts, masters, reviews, block keys and history, to the
row.

| step | before | now |
|---|---:|---:|
| the file read and normalized | 13.2 s | 9.5 s |
| block keys kept | 8.9 s | 9.7 s |
| pairs found and judged | 6.4 s | 4.3 s |
| indexes and keys made | 9.6 s | 5.6 s |
| **all of it** | **55.6 s** | **45.9 s** |
| memory at most | 0.95 GB | 1.01 GB |

- **A state's two letters are looked up.** Each record's state was
  checked against a list of the codes, made afresh for every record from
  the map of names: a quarter of reading the file. The codes are now a set,
  made once.
- **Indexes and keys are made three at once**, each lane on a connection
  of its own: the person table's key and what refers to it, the block
  table's index, and the history's. The block table's key waits for both
  the person table's key and the block table's index, as a key and an index
  on one table lock each other out.
- **A record's block keys are worked out once.** The pairs were found from
  the keys worked out again; now each key is kept as a number as it is sent
  to the block table, 3.6 million numbers, the 0.06 GB more memory. The
  order of the ids is worked out with them, so the block keys' step holds
  what the pairs' step lost. Sending the keys a part at a time from other
  threads, the next part worked out meanwhile, was tried: the golden
  records then took 4 s longer, more than the overlap saved.

### Golden records, 1.6 s less

Three loads of each, taken in turn, on the slower machine; the masters
are the same to the row, under the default policy and under one of
trusted sources:

| step | before | now |
|---|---:|---:|
| golden records made, masters and records kept | 13.8 s | 12.2 s |
| **all of it** | **42.8 s** | **41.5 s** |
| memory at most | 1.01 GB | 1.01 GB |

- **A master of one record is that record**, whatever the policy: 186,482
  of the 471,560 are. It is no longer sorted, nor each field voted on.
- **A master's records are sorted only if they are out of order.** A load
  gives them in the order of their ids already; they were copied and sorted
  for every master.
- **The votes are counted where the values are** (`survive.most_of`): each
  record of a master against each other, the few there are, for each field,
  where every value was copied out into a list to be counted. A tie still
  goes to the first record by id, and a missing value is still no vote; a
  test holds it to `most`. Past 64 records, a master is counted as before.

### Read on four threads, with jemalloc: 40 s to 30 s

Three loads of each, taken in turn, on the slower machine; the masters,
reviews, block keys and history are the same to the row, and so is the
report:

| step | before | now |
|---|---:|---:|
| the file read and normalized | 8.9 s | 3.1 s |
| block keys kept | 9.1 s | 7.7 s |
| pairs found and judged | 3.9 s | 2.7 s |
| golden records made, masters and records kept | 11.8 s | 10.0 s |
| indexes and keys made | 5.0 s | 5.7 s |
| **all of it** | **40.1 s** | **30.2 s** |
| memory at most | 1.01 GB | 1.01 GB |

- **An SSN's digits and an address's letters are kept as characters.**
  Each was made a string of its own and the strings joined, and the hash
  was written out a byte at a time with `format!`: the SSN's hash took 2.2 s
  of the million, the address 1.6 s. Now 0.55 s and 0.78 s; tests hold the
  hash to SHA-256 worked out elsewhere, and the address to what it was.
- **The rows are made records a part at a time**, 50,000 rows each, every
  part on a thread of its own while the next is read (`store.read_csv`).
  The parts are joined in the file's order, moved rather than copied.
- **The program's memory comes from jemalloc** (`main.allocator`). On four
  threads the file at first took 5.8 s, hardly less than on one: the rows'
  text is made on the reading thread and let go on another, and glibc's
  allocator takes a lock for each. With jemalloc the reading thread runs
  as fast as alone, 2.4 s of parsing, and the records are made beneath it;
  every step that makes and lets go of much text gained as well.

### Lume 1.11: 27 s to 22 s

Lume's release 1.11.0, and nothing of verity-lume's own changed. Three
loads of each, taken in turn; the machine was quicker this time, and the
program above took 27.3 s where it had taken 30.2 s. The masters, reviews,
block keys and history are the same to the row, and so is the report:

| step | before | now |
|---|---:|---:|
| the file read and normalized | 2.9 s | 3.1 s |
| block keys kept | 7.8 s | 4.4 s |
| pairs found and judged | 2.7 s | 2.2 s |
| golden records made, masters and records kept | 8.4 s | 6.1 s |
| indexes and keys made | 4.5 s | 4.8 s |
| **all of it** | **27.3 s** | **21.9 s** |
| memory at most | 0.95 GB | 0.96 GB |

- **`db.copy` makes the next part while PostgreSQL reads the last.** A
  part's rows were copied whole, then made text and sent, and the program
  waited for each. Now a part is 50,000 rows, made text on the program's
  own thread and moved, not copied. One part is in flight while the next
  is made. `psql`'s own `\copy` of the same rows takes 2.5 s for the block
  keys and 4.4 s for the golden records' tables, so both steps are now
  near what PostgreSQL takes to read them.
- **A record in a list that is only read is read where it is**
  (`people.at(i).name`), where it was copied out first: the pairs are
  judged in 2.2 s, not 2.7 s.

### The block table's index, begun early: 0.5 s less

Nine loads of each, taken in turn; the same masters, reviews, block keys,
history and report, to the row. The index step is a second shorter every
time; the whole load gains less, as the records' step took a little longer:

| step | before | now |
|---|---:|---:|
| golden records made, masters and records kept | 6.41 s | 6.67 s |
| indexes and keys made | 5.24 s | 4.28 s |
| **all of it** | **22.01 s** | **21.56 s** |

Timed one statement at a time from PostgreSQL's log, the step was the
block table's index (3.3 s), the longest of the three lanes, then the
block table's key (1.2 s), which waits for it.

- **A block key is compared byte by byte** (`COLLATE "C"`). The database
  sorts text as `C.UTF-8`, for which PostgreSQL does not use its quickest
  sort; under `"C"` the index takes 2.4 s instead of 3.4 s, made alone. A
  lookup by key still uses it, and `C.UTF-8` ordered UTF-8 by its bytes
  already.
- **The index is begun as soon as the block table is whole**, on a
  connection of its own, while the pairs are judged: nothing writes to the
  table after. The person table's keys and the history's indexes are made
  once the masters are kept, and the block table's key last, as before.

Tried, and no quicker: four parallel workers and 256 MB for the index
(slower, the lanes then contending for four cores); more `work_mem`, or no
JIT, for the block table's key (1.2 s each way); `max_wal_size` at 8 GB,
though checkpoints follow one another through the load; and no autovacuum
until the keys are made. An autovacuum begun on a table just loaded does
hold a key up for a second (`deadlock_timeout`) before it gives way, in
about one load in five here, but too seldom for three loads, or nine, to
show it.

What is left is mostly PostgreSQL contending with itself: the person
table's key takes 0.9 s alone and some 3 s in the load, and neither hint
bits, the data still to be written, nor memory accounted for it.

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
Verity keeps such a ZIP as no ZIP, and so did this, until a ZIP of four
digits was given its zero back (below).

## Finding pairs, and judging them

What the pairs took, of the 40 to 48 seconds a load of the million takes
(the same load varies by a few seconds from run to run, in reading the file
and in PostgreSQL's steps):

| | before | now |
|---|---:|---:|
| the pairs found | 7.3 s: PostgreSQL joined the block table to itself, and sent a million rows | 1.5 s, in memory (`pairs.lume`) |
| how each record's first name sounds | worked out for each pair, again | 0.4 s, once a record |
| **pairs found and judged** | **9.9 s** | **5.5 s** |

- **The pairs are found in memory.** Each block key becomes a 64-bit hash
  beside the record's place; sorted, a key's records lie side by side, and
  every two in a run are a pair, sorted again to keep each pair once. Two
  keys with one hash add a pair for the rules to judge, never a merge.
  The block table is still kept, for a record added later to find its
  candidates by.
- **A pair is compared once.** A comparison (`rules.Comparison`) holds, for
  each field, whether both records have it, and if so, whether the two are
  the same and, for a fuzzy field, their edit distance — worked out only
  as far as the loosest matcher looks, 4. Every rule reads it, and gives
  the score it gave before: a test holds each rule to the old scoring.
- **Lume copies a record taken out of a list** (`people.at(i)`, a field of
  it as well), and a field passed through `Person.field`. The comparison
  reads the fields where they are; the first record of a pair, the same for
  many pairs in a row, is taken out once. Lume's compiler could lend these
  instead: with the pairs found, judging them is most of what is left.

## What the matching finds

Verity's generator gives each person one email and phone in every source,
so the records of one person are known: the million records are 400,840
people. Scored by every pair of records that are one person:

| | before | now |
|---|---:|---:|
| merged by a rule, and wrongly | 0 | 0 |
| pairs of one person merged (recall) | 84.2% | 84.2% |
| reviews put to a steward, and of one person | 66,080, all | 70,720, all |
| people a steward is never shown | 4,640 | **0** |
| recall with every review approved | 98.97% | **100%** |

The rules that merge alone are the SOW's, as they were; what changed is
what reaches a steward:

- **A ZIP of four digits gets its leading zero back**, and the address rules
  can judge the third of the records they could not.
- **A near miss is a steward's** (`rules.near_miss`): a pair no rule met,
  that a rule which may merge alone — an SSN, a Medicare number or a
  carrier's ids anchoring it — scored within 0.05 of its minimum, with
  every exact field the same. "Jamaal" and "Jamaa", one SSN, birth date,
  last name and address, but a ZIP of three digits: rule 3 scores them
  0.943 of its 0.95. It goes to review as `SOW_03_..._NEAR`, and never
  merges by itself.

## Which review first

Every review in Verity's generated files is one person: two people there
differ in nearly everything, so no rule sends a steward a pair of them.
Real files have twins at one address, a junior and a senior, and people
with one name and birth date. `lume run -- lookalikes <in> <out>`
(`lookalike.lume`) adds one of each kind for every tenth person, each with
an email and phone of their own, so the truth counts them apart. To the
million records it adds 40,084, and the queue becomes 91,588 reviews:
70,720 of one person, 20,868 of two, all of the two under rule 16.

Each review now carries how likely its two records are one person
(`triage.lume`, the Fellegi–Sunter model). A load learns it from its own
pairs: how often one person's records agree in each field, counted over
pairs that are one person by the other fields (birth dates over pairs with
one SSN and name), and how often two people's do, over the pairs no rule
met. The queue puts the likeliest first, or the least likely, and shows
each field's part, in bits. The rules decide what merges, as before.

| ordered by | AUC | of the first 70,720, one person | first pair of two |
|---|---:|---:|---:|
| rule score | 0.9996 | 70,370 | 59,981st |
| likelihood | 0.997 | 70,532 | 46,301st |
| *within rule 16 (5,000 one, 20,868 two):* | | | |
| rule score | 0.998 | 4,933 of 5,000 | |
| likelihood | **1.000** | **5,000 of 5,000** | |

Within rule 16, where the two-people pairs are, the likelihood puts every
pair of one person before every pair of two; the score lets 67 juniors and
twins ahead of them. Across the queue the two are even: the score keeps a
rule's pairs together, and rule 16 scores lowest, while the likelihood
lets a pair of one person whose SSNs differ by two digits swapped fall
behind some look-alikes. SSNs are kept as hashes, so a swap cannot be told
from another SSN. The model costs the load 2.5 to 3 seconds of 55: each
pair's levels counted as it is judged, and 200,000 pairs picked at random.

## Searching the merge history

The *Merge history* page's search, `GET /api/merges`, over the 528,440
merge events a load of the million records makes. Measured on another
machine than the rest of this page, a cloud machine of 4 Xeon cores at
2.3 GHz and 15 GB, with PostgreSQL 16 on it as it comes; each the best of
three, a page of 50:

| asked for | found | seconds |
|---|---:|---:|
| the latest | 528,440 | 0.014 |
| from the 500,000th | 528,440 | 0.046 |
| one kind, one rule, or since a day ago | | 0.02 to 0.03 |
| a number, `#123456` | 4 | 0.003 |
| a name found nowhere, `zzzzqq` | 0 | 0.75 |
| `john smith` | 0 | 0.72 |
| a record's id, `EHR-0` | 17,007 | 1.12 |
| a name, `smith` | 2,534 | 1.13 |

Words are looked for in every event, in its records' names and ids among
the rest, so a search goes through all of them: to fill the page when it
finds less than a page, about 0.75 s, and to count them when it finds more,
about 1.1 s. Before a page that tells how many there are was left
uncounted, a search that found nothing went through them twice, in 1.8 s.
Faster would want an index on the events' records, which every load would
pay for.

## Loads after the rules changed: one, five and ten million

Measured on December 18 and 19, 2026, on a machine with 4 cores and 15 GB,
with PostgreSQL 16 on the same machine. Each file is Verity's 100k test file
copied by `scale`, plus made-up hard cases in every copy: twins with their
own SSNs and twins on one SSN, nicknames and spellings with one SSN,
neighbours in flats 4 and 6 of one building, and five people on one
placeholder SSN.

**A load had become three times slower.** The nickname list (rules 3 and
4) was handed to each pair wrapped in an option, and Lume copies a value it
wraps: every pair of records with one last name copied the whole list, some
1,800 names. Judging a million pairs went from about 4 s to 65 s. The list
is now passed as it is (`rules.seen_of`), and a test times 20,000 pairs
against a list of 5,000 names: 21 ms, where the copy took more than a
second. The matches are the same, pair for pair.

| | before the fix | now |
|---|---:|---:|
| 1,009,500 records (3 loads; the middle one) | 99.8 s, of which judging 65 s | **37.3 s**, of which judging 4.1 s |
| 5,047,500 records (1 load) | 551 s, of which judging 385 s | **193 s**, of which judging 26 s |

The million, step by step, now:

| step | seconds | memory after |
|---|---:|---:|
| read, checked and normalized | 13.9 | 1.4 GB |
| block keys | 3.0 | 1.3 GB |
| names sounded | 1.9 | 1.2 GB |
| 1,050,454 pairs found | 0.4 | 1.2 GB |
| pairs judged: 998,890 matched | 4.1 | 1.2 GB |
| masters planned: 436,470 | 0.4 | 1.2 GB |
| golden records made, masters and records kept | 9.0 | 1.5 GB |
| indexes and keys | 5.4 | 1.5 GB |

The load's own memory peaked at 1.8 GB for the million, and 7.2 GB for five
million; PostgreSQL's at 1.4 GB; the database was 1.2 GB and 6.0 GB.
27,480 pairs waited for a steward of the million, 137,373 of the five.

**Ten million do not fit in 15 GB.** A load holds what it loads in memory,
about 1.4 KB a record: ten million reached 13.3 GB while still reading the
file, and were stopped. A load that size wants a machine with some 20 GB, or
the file loaded in parts.

**`scale` kept every copy in the past.** Each copy was born two years and
13 days after the one before, so from the eleventh copy on, people were born
in the future, and the data-quality rules held them: half of five million.
A copy is now moved 743 days times its number, less a hundred years once
that passes 2024: every copy of 200 is born on its own days, none later
than 2024.

## Beside Verity

Verity's numbers, from its `docs/09_benchmarks.md` on the same kind of
machine, are not the same work, so set side by side with care:

| | Verity (Rust, SQL) | verity-lume (Lume) |
|---|---|---|
| a million records loaded afresh | 361.5 s: normalized in SQL (135.6 s), block keys (102.5 s), candidate pairs (92.0 s) — a CIL file of 2 million rows to a million records, and no clustering | 22 s: read, normalized, keyed, pairs found and scored, masters made and kept |
| clustering in memory | 549,000 records a second (38,930 records) | the plan of 471,560 masters from 987,310 matches in 0.8 s |
| a delta, a row at a time | 24 records a second, which its own page calls stale, before its batched candidate fetch; its projection for a million a day is ~45 minutes, ~370 a second | 319 a second into a million records, each row its own transaction |

Verity's own load does more than this one in SQL — it normalizes with
regular expressions in PostgreSQL, keeps provenance and a merge history — and
is built for 200 million rows on a large server. This one holds what it
loads in memory, which a million records fit in (1 GB); a hundred
million would not, and would want the pairs found and scored a part at a
time.
