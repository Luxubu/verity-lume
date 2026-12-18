# Verity on Lume

[Verity](https://github.com/Luxubu/verity)'s master-data matching, written in
[Lume](https://github.com/Luxubu/lume), with a web app built the way Verity's
is. Records from several sources are normalized, filed under block keys,
scored pair by pair under Verity's SOW match rules, and joined into one
master record per person. A pair a rule finds alike, but may not merge alone,
waits for a steward, who decides it in the browser.

- **The service** is a Lume program (`*.lume`) over PostgreSQL. It answers an
  API under `/api` (see `api.lume`), and serves the web app for every other
  path.
- **The web app** (`frontend/`) is React with TypeScript, Tailwind, Radix and
  TanStack Query and Table, from Verity's own scaffold. It has a dashboard,
  master records, a review queue, the decisions made, pages to match and to
  add a record, and to load a file of them.
- **The data** is the first 2,000 records of Verity's `test_10k.csv`, each
  person given a made-up SSN (`fixture.lume` says how, and why no one's).

## Running it

It needs Lume 1.10 or later (the live feed's tickets are signed with
`crypto.sign_until`, new in 1.10; 1.11 loads a file quicker), Node.js, and
PostgreSQL. `lume.toml` takes Lume's packages from its release `v1.12.0`,
at the commit `lume.lock` keeps; Lume's repository is public, so git
fetches it with no sign-in. Building it compiles jemalloc, the
allocator it uses, which wants a C compiler and `make`, as Rust's own
Docker image has. In Docker:

```sh
docker run -d --name lume-postgres -e POSTGRES_USER=lume -e POSTGRES_PASSWORD=lume -e POSTGRES_DB=lume -p 127.0.0.1:5440:5432 postgres:16-alpine
export LUME_PG_URL=postgresql://lume:lume@127.0.0.1:5440/lume
```

Then build the web app once, load the records, and serve:

```sh
(cd frontend && npm install && npm run build)
lume run -- load data/people.csv
lume run -- serve 127.0.0.1:8080
```

and open <http://127.0.0.1:8080>. A load starts afresh, so a database that
holds records already is refused, saying how many and what stewards did
with them; `lume run -- load <file> --replace` drops them and loads. Signing in needs a user; make the first
admin from the command line:

```sh
lume run -- user add ada admin
```

prints a password made for them, once (or set `VERITY_PASSWORD` to choose
it). `lume run -- user list` lists them; more are added in the app. A
password forgotten is made anew, shown once in the same way, with
`lume run -- user password ada`, which also ends their sessions.

**While working on the web app**, `npm run dev` in `frontend/` serves it
with hot reload on <http://127.0.0.1:5173>, handing `/api` to the Lume
service on 8080.

**For release**, `lume build -o verity-lume` makes one binary; run it from
this folder, so it finds `frontend/dist`.

## A health plan's ids, and the rules they anchor

A record may carry the ids a health plan's records do, as Verity's CIL
files have them: a Medicare Beneficiary Identifier (MBI), the Health
Insurance Claim Number before it (HICN), and a carrier's account, group and
member ids. Each is kept trimmed and in capitals, as Verity keeps them; a
file's columns of them are found by their names (`MEDICARE_BENEFICIARY_IDENTIFIER`,
`CARRIER_ID`, `MEMBER_ID`), and a record sent to the API may carry them.

They are what five of the eight rules want (the next section says why
eight):

| rule | anchors | |
|---|---|---|
| 4 | an MBI, a birth date, and a first name the same or close | merge |
| 11 | a HICN, a birth date and a first name | merge |
| 9 | a carrier's four ids, a birth date and a first name | merge |
| 10 | a carrier and a member id, a birth date and both names | merge |
| 15 | a carrier and an account, a ZIP, a birth date, and a first name close but not the same | a steward |

Many records at once — a load, a batch, a row fixed in quarantine — are
merged as Verity's bulk clustering merges them: a rule that may merge joins
two when every exact field is the same and a fuzzy one is the same, or
sounds the same and is near enough, whatever the pair scores. A record sent
alone to `POST /api/records` is merged by its score, as Verity's API does;
so "Jon" and "John" with one SSN and birth date merge in a batch, and alone
do not. Either way, the rules with an id are tried first, then the address
rules, which merge too, then a steward's: a pair that an address rule and a
carrier's or HICN rule both match is merged, and credited to the id.

A record is found by an `MBI`, a `HICN` and a `CARRIER_MEMBER` key, as
Verity's server files one. Rule 15's pairs share none of those, nor a
first name and birth date — that is what makes them close — so a carrier
and an account are a key here too, `CARRIER_ACCOUNT`, which Verity's
server has not; without it, rule 15 sees no pair.

## Eight rules, and the eight retired

Eight of the sixteen SOW rules are here, with their SOW numbers and codes
(`rules.lume`):

| rule | wants | |
|---|---|---|
| 3 | an SSN, a birth date, and a first name the same, close, or a nickname of it (with one last name) | merge with the same first name; a steward otherwise |
| 4 | an MBI, a birth date, and a first name the same, close, or a nickname of it (with one last name) | merge with the same first name; a steward otherwise |
| 9 | a carrier's four ids, a birth date and a first name | merge |
| 10 | a carrier and a member id, a birth date and both names | merge |
| 11 | a HICN, a birth date and a first name | merge |
| 6 | a first name, a birth date, an address the same or close, and a city | merge |
| 7 | rule 6's, and a ZIP | merge |
| 15 | a carrier and an account, a ZIP, a birth date, and a first name close but not the same | a steward |

The other eight are gone. Seven each matched only pairs that one of these matches too, and
decided them the same way, so they are gone:

| retired | wanted | whose pairs they are now |
|---|---|---|
| 1 | both names, a birth date and an SSN | 3's: it is rule 2 with a last name |
| 2 | a first name, a birth date and an SSN | 3's: the same first name is near enough |
| 5 | both names, a birth date, an address, a city and a ZIP | 6's: it is rule 14 with a last name |
| 8 | both names, a birth date and a carrier's four ids | 9's: it is rule 9 with a last name |
| 12 | a first name, a birth date and an MBI | 4's: the same first name is near enough |
| 13 | a first name the same or close, a birth date and an MBI | 4's: the same fields and weights |
| 14 | a first name, a birth date, an address, a city and a ZIP | 6's: the same address is near enough |

Rule 16 — an address, a city and a ZIP, a birth date, and a first name
loosely close (within four letters), for a steward — is retired as not
needed: it only ever asked a steward, its "close" was any two short names
(Tom and Ann are three letters apart), and it reached its 80% with the
first names not matching at all. Pairs it put to a steward with one SSN
are rule 3's near misses now, and still go to a steward; with no id, a
nickname and one address join no one. What it was there for, a member who
goes by Bill, rules 3 and 4 now do with the nickname table (next section).

Rules 6 and 7 merge, as the SOW says; before, they went to a
steward, as Verity's did. An address is the weakest of what they rest on —
a household shares one — so two people with one first name and birth date
at one address are merged, even with two SSNs; Verity's twin and
same-source checks are not here (twins are shown to a steward, below). Merges from before keep the codes of the
rules that made them, and reviews a rule 6 or 7 opened before stay open
for a steward.

For 2 and 12 to go, a fuzzy rule in bulk joins two first names that are
the same though they have no sound, as an initial has none. Merges and
reviews from before keep the codes of the rules that made them, rule 16's
too.

## Nicknames

A member who is Robert to the plan may be Bob to the clinic. Rules 3 and 4,
which rest on an SSN or an MBI, count a first name and its nickname as the
same name (a similarity of 0.90, just under one typo) when the two records
have the same last name: Bob Hale and Robert Hale with one SSN and birth
date score 0.966, and match; a steward decides them (next section). With two last names, or one
missing, a nickname counts for nothing: a placeholder SSN shared by
thousands, with one birth date, would otherwise join Jerry Lane and
Gerald Moss. No other rule uses nicknames — an address and a nickname are too
little to merge two people, as a father Robert and a son Bob at one address
show.

The nicknames are a table, `mdm_config.name_nickname`, seeded from an open
list (`data/nicknames/`: 2,823 pairs from Old Dominion University's
[nicknames](https://github.com/carltonnorthern/nicknames) list, Apache-2.0;
its NOTICE says what was changed). A pair links two names directly, either
way round: Bob and Rob, both short for Robert, are not one name, nor are
Albert and Alfred through Al. The list is English and African American
names mostly; others are for an admin to add.

The **Nicknames** page (`/nicknames`, `GET /api/nicknames?q=&limit=&offset=`)
finds a pair by either name, for anyone signed in. An admin adds one
(`POST /api/nicknames` with `full_name`, `nickname` and a `note`) or
switches one off or on again (`PUT /api/nicknames/<id>` with `active` and a
`note`); nothing is deleted, a seeded pair can be switched off, and each
change is in the audit. A change counts for records matched after it;
nothing already merged is matched again. In the review queue, a pair whose
first names the table links shows **Nickname** — "Bob is short for
Robert" — in place of a red *Differs*.

## One SSN, two first names, and twins

Twins share a birth date, a last name and a home, and often a phone, an
email and a plan account; and a child may be enrolled on a parent's SSN.
So rules 3 and 4 merge on their own only when the first names are the same
(case, accents and punctuation aside). A pair they match with another first
name — a nickname, a spelling, a typo — goes to a steward instead, under
the rule's code with `_NAME` (`SOW_03_FUZZY_FIRST_DOB_SSN_NAME`), and the
review queue says **Same SSN, different first name**. If another rule that
merges matches the pair too, as rule 10 with a member id and both names,
that rule decides. Merges from before stay as they are.

Two people **look like twins** when they are in two masters, with one birth
date and last name, two first names, and one of: the same address and ZIP,
the same phone, the same email, or the same carrier and account. Matching
never merges anyone for it or keeps anyone apart for it; it is for a
steward to see:

- the review queue marks such a pair **Possible twins**, with why, and
  **Possible twins** shows only those (`GET /api/reviews?twins=true`);
- a person's page says "May have a twin", with a link to the other and,
  for a steward, **Twins** and **Not twins**
  (`GET /api/masters/<id>/twins`; `POST /api/masters/<id>/twins/<other>`
  with `verdict`, `twins` or `not twins`, and a `note`);
- **Possible twins** on Master records counts and lists those no steward
  has decided (`filter=twins`).

A steward's word is kept in `mdm.twin_check`, with who and when; the
latest counts. Keeping apart a review whose pair looks like twins records
"twins" by itself. A master is never joined to another by a later record,
so twins kept apart stay apart.

## Addresses in the USPS's standard form

Every street address is put in the Postal Service's standard form when it
comes in (`postal.lume`), by the rules of USPS Publication 28: "123
northwest First Avenue, apartment 4b" is kept as `123 NW 1ST AVE APT 4B` and
shown as "123 NW 1st Ave Apt 4B". Suffixes, units and directions come from
the publication's own lists (`usps.lume`: 561 spellings of 199 suffixes,
the secondary unit designators, the eight directions), which the
publication, public domain, has changed little in decades. They are taken
from the tables of usaddress-scourgify 0.7.1 (MIT), with two of its
spellings put back as the publication has them; `scripts/usps_tables.py`
regenerates the file. Checking once a year for a new edition of
Publication 28 is enough. Nothing is sent anywhere: no address is checked
against an outside service, so no ZIP+4 and no "does it exist".

Each record keeps three things about its address:

- `address_as_sent`: the line as the source sent it, for an audit and to
  standardise again if the tables change. Records kept before this have
  none; the line before them was already tidied.
- `address`: the standard line, which the golden record, the contacts and
  the block keys use.
- its parts, each a column: `addr_number`, `addr_predir`, `addr_street`,
  `addr_suffix`, `addr_postdir`, `addr_unit_type`, `addr_unit`, `addr_po_box`,
  and `addr_status`, `parsed` or `unreadable`.

On a master's page, clicking a record's address in Source records opens its
Address panel: the line as sent, the standard line, its parts, and whether
it could be read; the API sends the parts with each record
(`address_parts`), read again from its standard line.

An address with no house number, or none of a street, is `unreadable` and
kept as tidied words; a built-in Note, "An address should read as a house
number and a street, or a PO box", lists it on the Problems page. It holds
nothing back and sets nothing aside.

Rules 6 and 7 compare two addresses by their parts, not as one line:

- the house number, and a PO box, must be the same;
- a direction (NW), a suffix (Ave) and a unit (Apt 4) must agree where both
  have one; one left out is fine, so "123 Main St Apt 4" and "123 Main St"
  are one address, and "Apt 4" and "Apt 6" are two;
- the street's name may be a slip apart: one letter in a name of four
  letters or fewer, two in a longer one; a word of it that is a suffix's or
  a direction's counts the same long or short, so "St Paul" and "Street
  Paul", or "Mt Vernon" and "Mount Vernon", are one name;
- two unreadable addresses are compared whole, as before; one unreadable
  and one read into parts are two addresses (a load never puts them side
  by side, so a record sent alone does not join them either).

So neighbours (123 and 124 Main St, or two flats in one building) are no
longer one address, and "123 Main Street" and "123 MAIN ST." always are. A
load groups addresses by house number and how the street sounds, so it
finds the pairs a record sent alone would. The Review queue says how two
addresses compare in words: "The same building, a different unit: APT 4
and APT 6".

Migration 024 adds the columns. The first start after it puts every stored
address in the standard form, a page at a time, beside the requests the
service answers, so a large database is up at once; each page holds its
records' keys and masters as a load does. It rebuilds the masters whose
address line changed, and a steward's choice of an address follows it. An
index (migration 025) finds the addresses left at once, at every start.
Merges made before stand; a pair the new comparison would not have joined
stays merged, for a steward to undo if it is wrong. Comparing by parts is
the one place matching reads an address (`postal.compare`), so checking
addresses against a validation service later would plug in there.

## Which review first

The review queue puts first the pairs likeliest to be one person, or, at a
steward's choice, the least likely, and shows why: each field's part, in
bits for or against — an SSN the same, a birth date that differs. The
likelihood is the Fellegi–Sunter model's (`triage.lume`), learned by each
load from its own pairs: how often one person's records agree in a field,
and how often two people's who share a key do. It orders the queue and
merges nothing; the rules decide that. Reviews from before a load had a
model are listed after, by their rule's score. `docs/SCALE.md` says how it
does with twins, juniors and namesakes in the queue.

## Data quality

Every record is checked before it is kept, however it comes: a row of a
batch, a record sent alone to `POST /api/records` or from *Add a record*, a
row of a file `load`ed afresh, a row of quarantine fixed. `POST /api/match`
checks one as it would be kept, and keeps nothing.

What cannot be read at all holds a record whatever the rules say: no id, a
birth date that is no day (`1980-02-30`), a state that is none of the
United States', a row of the wrong length, an id another record has.

Then the data-quality rules look at its values, as Verity's `ref_dq_rules`
do. Each looks at one field — its name, first and last together, too — for
every source or for one:

- **it is there** (`required`);
- **it has a shape**, a regular expression (`format`): a ZIP of 5 or 9
  digits, an MBI as CMS issues them, an SSN in an area the SSA issues;
- **a date falls in a range** (`range`): `1900-01-01..today`;
- **it is one of a list**, or **none of one** (`one_of`, `not_one_of`),
  their case aside: an SSN that is a placeholder, as `123-45-6789`.

A rule looks at a value as the record keeps it: a name in lower case, a ZIP
of four digits given back the leading zero a spreadsheet dropped, an id in
capitals. A value wrong as it came and right as it is kept is *fixed*, and
said so — `2134` read as `02134` — but is no problem. One that cannot be
kept at all, a ZIP of three digits, is judged as it came.

What a rule does when a record breaks it:

- **hold** (`fatal`): the record is not kept. A batch's row, or a loaded
  file's, waits in quarantine for a steward to fix — it is checked again —
  or drop; a record sent alone is refused, `422`, with what holds it.
- **flag** (`warn`): the record is kept, with the problem. An id a rule
  flags — an SSN, an MBI, a HICN, a carrier, account, group or member id —
  is *set aside*: kept to be shown, and matched on by no rule, since no
  block key is made of it. So two records that share the placeholder SSN
  `123-45-6789`, a birth date and a first name, as twins may, are not
  merged on it.
- **note** (`info`): the record is kept, with the problem, and that is all:
  an id is matched on still.

What the rules find is kept with each record, or each row held, in
`mdm.finding`: the rule, the field, what it found, and the value as it came
— never an SSN's, which is kept only as its hash, set aside with it.
`GET /api/people/{id}` and a master's records say which ids are set aside.

### The Rules page, and checking every record again

Anyone signed in reads the rules on the *Rules* page (`/quality/rules`,
under *Quality*); only an admin changes them. Each is written as a
sentence — "ZIP code must be 5 digits, or 9 as 02134-0001 — or it is
flagged" — with what that does to a record, who changed it last and when,
and a switch to turn it off or on. The rules that cannot be turned off, the
ones that hold whatever the rules say, are listed under *Always checked*.

A rule is made from a field and a ready-made check (`preset`): it is filled
in; a date in a range; a ZIP, an SSN, an MBI, a HICN or a state of the
right shape; an SSN the SSA issues; no placeholder; one of a list or none
of one; or, for an expert, a pattern of one's own. As one is made, *Try a
value* says what a value sent would come to (`POST /api/dq-rules/try`,
`{rule, value}`): passes, is fixed and kept as what, has a problem, or is
held whatever the rule says. *Look* says what the rule would find in the
records kept (`POST /api/dq-rules/preview`, `{rule}`): how many, by source,
and five of them, judging every record, or 100,000 chosen at random where
there are more, and saying so. An SSN is kept only as its hash, so a rule
for one cannot be tried on the records kept.

A rule saved, turned off or on, or removed has every record kept checked
again, in the background, as a batch is read: the page shows how far it
has come, and an admin can ask for it (`POST /api/quality/recheck`;
`GET /api/quality/summary` says how the last one went, as `recheck`). It
judges each record by today's rules, replaces what was found in it, and
sets its ids aside or gives them back, with their block keys. It merges
and splits nothing: a record whose MBI is given back is matched on it by
the next record that shares it. It reads the values as they came, kept for
the values that were fixed or set aside (`mdm.person.came`), so a rule
turned off and on again finds what it found before. An SSN rule changed
judges the records that come after it, though one turned off gives back
the SSNs it set aside. A re-check stopped by a restart goes on from where
it was; one asked for as another runs takes its place.

`GET /api/dq-rules` lists each rule with its `preset`, `updated_by` and
`updated_at`, and the built-in ones with `built_in: true`. The built-in
checks are rules in the table too, so every problem names a rule; they
cannot be changed or deleted (`409`). A rule that has found problems cannot
be deleted either (`409`), so they keep the rule that found them: switch it
off instead.

Anyone signed in sees what was found, under *Quality* in the menu:

- **Overview** (`/quality`, `GET /api/quality/summary`, `?source=` for one):
  the share of records no rule found a problem in; the rows held, waiting
  for a steward; the records flagged, and how many ids are set aside; the
  values fixed. Then each source with its share clean, its rows held and
  the rule that found most in it; each field, how many records have a value
  in it and how many of those pass every rule; and the rules that found
  most. Each number taps through to the problems behind it.
- **Problems** (`/quality/problems`, `GET /api/quality/problems`): each
  problem found and each value fixed, the latest first and fifty at a time,
  with its record and master, or the line and batch of a row held. A
  search finds a record id, a name, a rule, or a master's number (`#23`);
  `source`, `field`, `rule`, `severity`, `kind` (`problem` or `fixed`) and
  `held` (`true` for rows held, `false` for records kept) narrow it. A row
  held is listed until a steward fixes or drops it.
  `GET /api/quality/rules` counts what each rule found.
- **On a master's page**, a *Data quality* card lists each record's
  problems, and an id set aside is struck through where the ids are shown.
- The **dashboard** shows the share clean, and a batch's page marks the
  fields that held a row when a steward opens it to fix.

An SSN is never shown in any of them: what a rule found in one says
`(not shown)`.

The rules begin as Verity's own whose fields are here — a birth date is
needed and must be past 1900; a name, and a ZIP's, an SSN's and an MBI's
shape are flagged — from `migrations/003_dq_rules.sql`, with the MBI's
letters as `migrations/015_mbi_letters.sql` puts them right.
`migrations/016_quality.sql` takes an MBI with the dashes CMS prints it
with (`1EG4-TE5-MK73`), and adds two rules for an SSN, both flags: one
written in place of a real one, a digit nine times or `123-45-6789`; and
one the SSA never issues, with a group of `00` or a serial of `0000`.
`migrations/017_rules_recheck.sql` gives each rule its ready-made check and
asks for one re-check, so the records kept before this release are judged
once, at the first start after it. The demo loader (`scripts/demo_data.py`)
turns the second SSN rule off, since the demo's SSNs are ones the SSA never
issues, so that none of its people could be real.

### Dealing with a problem

Every problem has a way out, and the Problems page (`/quality/problems`) is
a work list: it shows the **open** ones first, each with what is wrong,
**what to do** about it, the record, and buttons for a steward or an admin.
A viewer sees the same and changes nothing. Its chips show the others:
**accepted**, **corrected** and **fixed automatically**. The overview counts
open problems only, with how many were accepted or corrected, and how long
the oldest open one has waited.

- **What to do.** Each rule says, in a sentence an admin can change on the
  Rules page: "Check the member's Medicare card. An MBI is 11 characters
  like 1EG4-TE5-MK73, with no S, L, O, I, B or Z." The ready-made checks
  begin with one each (`migrations/019_problem_fixes.sql`).
- **Not a problem.** A steward accepts it, and says why
  (`POST /api/quality/problems/{id}/accept`, `{"reason": "…"}`). It leaves
  the open ones, and is kept with who and why, in `mdm.finding_decision`; a
  re-check keeps it. It is about the value it was found in: if the value
  changes, the problem is open again. An id it set aside is matched on
  again. *Reopen* (`…/reopen`) withdraws the acceptance, kept too.
- **Correct.** A steward changes the record's values, and says why
  (`POST /api/records/{id}/correct`, the fields of `POST /api/records` and a
  `reason`; a blank SSN keeps the one it has). The new values are checked as
  a new record's: a problem that holds a record refuses the correction,
  `422`. The values it had are kept in `mdm.correction`, with who, how and
  why — an SSN only as whether it changed, its hash apart, never shown —
  and a problem the correction took away is kept, marked *corrected*. The
  master's record is worked out again. A master's page lists its records'
  corrections, each with *Put back the earlier values*
  (`POST /api/corrections/{id}/put-back`), a correction of its own.
- **Fixed at the source.** A source corrects a record it sent with
  `PUT /api/records/{id}`, as a steward does but with no reason needed; and
  a file loaded with *Update records already loaded* corrects each record
  whose id it has, counts the rows with the values a record already has as
  *unchanged*, and adds the rest. Without it, such a row waits in quarantine
  as a record sent twice. *Download* on the Problems page
  (`GET /api/quality/problems.csv`, the same filters) writes the problems
  found as a file to send to the source; an SSN is never in it.

A record a correction or an acceptance gives a matching id may now match
another master's. The pair goes to the Review queue, marked "Matched after
a correction" (or "after a problem was accepted"), even under a rule that
merges on its own: a typo in an ID must not join two people unseen. Nothing
merges, and a master is never split by a correction; *Undo* on its history
takes a record out.

## Finding a master

The Master records page lists one master per person, the most records
first, each with the sources its records came from and how many from each.
Four tiles over it count, and when one is clicked show only, the masters
joined from two sources or more, those with a data-quality problem still
open, and those with a pair waiting in the Review queue. A source and a sort
(most records, newest, name, oldest first) narrow and order it further;
the list's column headers sort it too.

One search box finds a master by a name, a birth date written either way
(1971-02-14, 02/14/1971 or 2/14/1971), its number (`#212`), a record's id,
a plan's member id, an MBI with or without dashes, a HICN, or a whole SSN.
An SSN is found by its hash, as it is kept, so only all nine digits find
one; the page sends a search in a request's body rather than its address,
leaves an SSN out of its own address, and the audit keeps a search that is
an SSN as `q=(an SSN)`.

- `GET /api/masters?q=&filter=&source=&sort=&limit=&offset=` — a page of
  them; `filter` is `several`, `problems` or `review`, `sort` `records`,
  `newest`, `name` or `born` (the oldest first). Each master has its `sources`, and the answer says what
  the search was read as (`said`: `SSN`, `birth date 1971-02-14`, …).
- `POST /api/masters/find` — the same, as `{q, filter, source, sort, limit,
  offset}`: what the page uses.
- `GET /api/masters/summary` — the tiles' counts.

## A master's history, and undoing it

Each time records come together is kept, as Verity's `merge_event` keeps
it: a rule joining a record to a master — at a load, in a batch, or one
record sent — and a steward joining two masters by deciding a review, each
with the rule, the score, who sent it or decided it, and when. A master's
page shows its history, the latest first.

The *Merge history* page shows them all, across every master, the latest
first and fifty at a time: which records joined which master, by which rule
and score or which steward, and why; and each undoing, and what it undid.
Its search looks in the records' names and ids, the masters' names, the
rule, who made the event and why, its case aside; a number, `23` or `#23`,
finds event 23 and master 23's events. It narrows to a kind (by a rule, by
a steward, undone), to one rule, and to today or the last 7 or 30 days,
and keeps the search in the page's address, to share or come back to. In
the API, for a viewer too: `GET /api/merges?q=&kind=&rule=&since=` (`since`
in milliseconds since 1970), with `limit` (at most 200) and `offset`, gives
a page of them and how many there are in all; `GET /api/merges/rules`
gives each rule and how many events name it.

A master is never deleted. One a steward merges into another is kept,
marked merged into it, and one an unmerge leaves with no records is kept,
marked emptied; neither is listed or counted, and undoing the merge brings
it back. So every master number in the history still leads somewhere:
`GET /api/masters/<id>` and `/tree` for a master merged away answer with the
master it went into, and `merged_from` (`{"id", "into"}`), and the web app
opens that one, saying so; for an emptied one they answer `404`, pointing
at its history.

A steward may undo either, as Verity's unmerge does:

- **a steward's merge**, *Undo the merge*: the master it took in comes
  back under its own number, with its records, and the review it decided
  is open again;
- **a rule's join**, the scissors beside a record: the record is a master
  of its own, and a review puts the pair to a steward, to say whether the
  rule was right.

Only what is still where the joining put it can be taken back; an undoing
is kept too, and is not itself undone.

A master's *Merge tree* draws the same: the master, and an arrow into it
from each record and each group of them that merged into it, by which rule
and score, or which steward. Looking at a node lights its way to the
master. A steward takes out any record, the first one too, or a group, with
*Unmerge*: pointing at the button shows what would leave, and what left
stays in the tree, dashed, with *Merge back* where a review would bring it.
A group comes back under its old number if that is free; a record is a
master of its own. In the API: `GET /api/masters/<id>/tree` and
`POST /api/masters/<id>/unmerge`.

Each record shows when it was received, and, if a source sent it again or
a steward corrected it since, when it was updated; each arrow in the tree
says when its merge or unmerge was. A master's page lists its source
records with the same times. Both answers carry them on each record as
`received_ms` and `updated_ms` (null unless it changed a second or more
after it arrived). A record kept before these times were (migrations/022)
has as its received time the earliest known of it: when it was last sent,
first corrected, or first merged.

The app asks before it merges or unmerges, wherever a steward does either:
it says what will happen, shows a merge's two masters, the one that goes
and the one that stays, and wants a reason, as Verity does. The reason is
kept with the event, in the master's history. Through the API it is
optional, as Verity's is.

## What changed, as it happens

Each change to the masters is noted with the transaction that makes it, as
Verity's outbox notes it — a record added and what became of it, two
masters merged, a joining undone, a review kept apart, a batch finished,
the records loaded afresh, a new survivorship policy — so the change and
the note of it are kept together or not at all. Changes are numbered in
the order they are kept, and kept a week.

`GET /api/events?after=n` gives those after the change numbered `n`, the
oldest first; `?latest=n` the last `n`. Another system reads after the last
one it had, and misses none, whenever it asks. Asked for as an event stream
(`Accept: text/event-stream`, what a browser's `EventSource` asks for), it
sends each as it happens, for as long as the client listens; a browser
that reconnects carries on from where it was. The dashboard shows the
latest changes, and each new one as it comes.

An `EventSource` sends no header of its own, so a program signed in with
an API key, or a page served from elsewhere, asks first for a **ticket**:
`POST /api/events/ticket` gives one, good for a minute, to open the stream
with as `GET /api/events?ticket=...`. It is the user's number signed with
the service's own secret (`crypto.sign_until`), made by the first instance
to want it and kept in `mdm_auth.signing_key`, so any instance reads any
other's tickets; nothing is kept for a ticket itself. One that was changed,
or whose minute has passed, is refused, saying which.

Each instance listens for changes once (PostgreSQL's `LISTEN`), whichever
instance made them, and its streams read what is new when it hears; at
most sixteen are open at once, and they end when the service stops.

## Which value a master keeps: survivorship

Where a master's records disagree — `Conor` from one source, `Cono` from
another — its record keeps what most of them say, unless an admin says
otherwise on the *Survivorship* page, as Verity's source trust does:

- **each source a rank**, 1 the most trusted;
- **each kind of field** — the name, the birth date, the address — kept as
  what most records say, or as what the most trusted source that has it
  says;
- **a rank for one kind of field alone**, where a source is trusted more,
  or less, for that: CLAIMS for addresses, say.

A name is taken whole, first and last from one record, and so is an
address — street, city and ZIP — so a master never has one source's street
in another's city. Saving makes every master's record again, and says how
many changed; a master's page says how each of its fields was chosen.
Records joining masters as it saves are worked out by the new policy too:
it waits for the changes that read the old one, and leaves a master that
changed as it read to what changed it. The policy is kept in `mdm_config`,
which a load leaves alone.

## Phones, emails and languages

A record may carry a phone, an email and the language its member prefers,
beside its address: a file's columns of them are found by their names
(`Phone`, `Home Phone`, `Email`, `Preferred Language`), and a record sent to
the API, added on *Add a record* or corrected may carry them. Each is kept
tidied: a phone as its ten digits (`(206) 555-0142`, `206.555.0142` and
`1-206-555-0142` are one), an email in small letters, a language as its
code, whatever it came as (`Spanish`, `Español`, `SPA` are `es`). A
language the app does not know is kept as it came.

A master gathers every one its records have, so a member has as many
addresses, phones, emails and languages as their sources sent. Its page
shows them on the *Contact* card, each once, with the sources that sent it,
how many records have it, and when it was last sent. One of each kind is
its **primary**:

- the one a steward chose, while a record that has it is the member's;
- or else, for an address, the one the master's record keeps
  (*survivorship*, above); for the others, a valid one before one a check
  flags, then the most trusted source's, then the one most records have,
  then the one sent last.

A steward or an admin may make another the primary, or mark one outdated —
a phone that is no longer theirs, mail sent back — and later restore it,
each with a reason. An outdated value is never the primary, and is folded
away on the card. Each choice is kept, with who made it, when and why, and
the card shows them under *Show choices*. A choice goes with the records
that had the value: if one is taken out of the master, its choice leaves
with it, and comes back if it is merged again. The master's address is its
primary address, so choosing one changes the master's record.

None of them is matched on. A household shares a phone and an email, so the
rules never merge on them; the Review queue shows them beside each other,
marked as the other fields are, to help a steward decide. Three checks,
which flag, look at them: a phone of ten digits, an email with a name, an
`@` and a domain with a dot, and a language the app knows.

- `GET /api/masters/<id>/contacts` — the lists and the choices made.
- `POST /api/masters/<id>/contacts` — `{kind, key, choice, reason}`, a
  steward's or an admin's: `primary` or `outdated`.
- `POST /api/masters/<id>/contacts/<choice>/withdraw` — undo a choice.

The columns, and the table the choices are kept in, came with
`migrations/020_contacts.sql`; records from before have none until a source
sends them. The masters' CSV export does not have them yet.

## Loading a file

A steward loads records as a source sends them, a CSV file, from *Load a
file*: the file is uploaded and saved as it arrives (up to 200 MB), and its
header and first rows are shown, with each of Verity's columns matched to
one of the file's by its name — `Patient ID`, `Given Name`, `Postal Code` —
to be changed as needed. The source names where the records come from, and
begins each record's id (`CLINIC_NORTH-p-100`).

The file is then read in a batch, a row at a time, as other requests are
answered; its page shows how far it has got. Each row is checked first, as
every record is (*Data quality*, above). A row that cannot be read, or that
a rule holds, waits in quarantine with the reasons, for a steward to fix —
it is checked again — or drop. One a rule only flags or notes is kept, with
what was found, and the batch lists it as *noted*. A ZIP of four digits
gets back the leading zero a spreadsheet dropped, `2134` as `02134`; one of
fewer is kept as no ZIP, as Verity keeps it.

A row that is kept is merged as Verity's batches merge: into a master, or a
master of its own, put to a steward if a rule finds it like another. An SSN
is never kept as it came: a row in quarantine keeps only its hash, as a
record does. Two
stewards fixing or dropping one row at once: one of them does, and the other
is told it was done.

Each row is kept with the batch's count and the line it got to, in one
transaction. If the service stops as it reads a batch — it is restarted, or
its machine goes — the batch is read on from the line after the last kept,
by this instance or another, once no row has been kept for two minutes: a
minute or two after the service is back. No row is kept twice, or left out.
One whose file is not on the machine that looks fails, saying so.

*Export CSV* on the masters page sends every master as CSV, made as it is
sent.

## Users and keys

Each user is one of three roles:

- a **viewer** reads: masters, the review queue, the decisions;
- a **steward** also decides reviews and adds records;
- an **admin** also keeps the users (the app's *Users* page) and the API
  keys (*API keys*).

A user is never deleted, since the audit names them: an admin
**deactivates** one (*Deactivate*, or `DELETE /api/users/<id>`), which ends
their sessions and stops their password, their keys and single sign-on,
and can **reactivate** them (`POST /api/users/<id>/reactivate`). An admin
cannot deactivate themselves.

A password is kept as its argon2id hash. Signing in starts a session of
eight hours: its token goes to the browser in an `HttpOnly` cookie, and is
kept only as its SHA-256, so the table of sessions lets no one in. A wrong
password and an unknown user are answered alike, after the same work.

A password cannot be guessed at speed: once a name's password has been got
wrong five times in a quarter of an hour, the name is refused — `429`, with
`Retry-After`, its password not even checked — until the first of the five
is a quarter of an hour old. Tries while it is refused do not count, so no
one can keep a user out for longer by trying more; signing in clears the
count. A name no one has is counted the same, so a refusal says nothing of
who has an account. The count is kept in the database
(`mdm_auth.login_failure`), so every instance keeps the same one, and tries
for one name sent at once are counted one after another.

Tries are counted by where they come from too, so one machine cannot try a
common password for every name: once thirty wrong passwords have come
from one address in a quarter of an hour, whatever names they were for,
tries from there are refused the same way, the right password too, until
the first of the thirty is a quarter of an hour old. Thirty, not five, as
many people may sign in from behind one address, an office's. Where a try
comes from is the address its connection came from; behind a proxy that is
the proxy's, so set `VERITY_CLIENT_HEADER` to the header the proxy says the
client's address in — `Fly-Client-IP` on Fly.io, as `fly.toml` does, or
`X-Forwarded-For` behind one proxy that adds to it (its last address is
the one taken). Set it only where the service is reached through that
proxy alone: any client can send the header, and it is believed whenever
it is named.

A program uses an **API key**, which an admin makes in the app and sees
once, sent as `X-API-Key: vl_...`; or a session's token as
`Authorization: Bearer ...`. Users, sessions and keys are in the schema
`mdm_auth`, which loading the records leaves alone.

## Single sign-on

People can sign in through their organisation's identity provider — any
that speaks OpenID Connect: Okta, Google, Keycloak, Auth0 — as well as with
a password here, or instead of one. These settings turn it on:

| | |
|---|---|
| `VERITY_OIDC_ISSUER` | the provider's issuer, as its `/.well-known/openid-configuration` names it: `https://accounts.google.com`, `https://<org>.okta.com`, `https://<host>/realms/<realm>` |
| `VERITY_OIDC_CLIENT_ID` | the client id the provider gave the service |
| `VERITY_OIDC_CLIENT_SECRET` | the client's secret: a secret, so `fly secrets set`, never `fly.toml` |
| `VERITY_OIDC_REDIRECT_URL` | where the provider sends people back, registered there too: the service's own address and `/api/sso/callback` |
| `VERITY_OIDC_LABEL` | the button's words, *Sign in with …*; `single sign-on` unless set |
| `VERITY_OIDC_CLIENT_AUTH` | `post` for a provider that wants the secret in the form; unset, it goes in a Basic header, where the provider takes one |
| `VERITY_OIDC_EMAIL_DOMAINS` | the organisation's email domains, by commas, `example.com,example.org`: set, only someone whose confirmed email is in one of them signs in |
| `VERITY_OIDC_HOSTED_DOMAIN` | for Google: the organisation's Workspace domains, by commas, as an ID token's `hd` names them: set, only an account of one of them signs in, not a personal Google account, nor another Workspace's. Just one also asks Google to offer that domain's accounts alone |

The first four all, or none: given some, the service will not start, nor
given either of the last two without them. The
issuer and the address sent back to are `https`, but for the machine's own
(`localhost`, `127.0.0.1`), to try it. The provider is asked for its
settings at each sign-in, so a change there needs no restart.

**Who may sign in** is still an admin's to say: someone an admin has
added for single sign-on, with their work email for the username — on the
app's *Users* page, ticking *Signs in with … only* for an account with no
password here, or `lume run -- user add jsmith@example.com viewer --sso`.
The first time they sign in, the account named by the email the provider
has confirmed is theirs is linked to them: to the provider's own id for
them, not the email, so from then on it is theirs whatever their email
becomes, and no one else's — someone given that email later is refused.
Someone with no account is refused, and none is made for them.

An account made with a password is never linked by its email: it is
someone's already, who signs in with the password, and a provider may
still call an email confirmed for whoever held it once. To let its person
sign in through single sign-on too, an admin who knows that email at the
provider is theirs allows it — *Edit*, *Allow single sign-on*;
`PUT /api/users/<id>/sso`; or `lume run -- user sso jsmith@example.com` —
and the next to sign in with the email is linked to it. An account can
have a password and single sign-on both; one with no password can be given
one later, and cannot sign in with a password until then. Someone whose
account at the provider was made anew is unlinked by an admin (*Edit*,
*Unlink*, or `DELETE /api/users/<id>/sso`), which ends their sessions; the
next to sign in with the account's email is linked to it instead.

**What is checked**: the sign-in is OpenID Connect's code flow, with PKCE
(S256), a `state` tied to the browser by a signed cookie good for ten
minutes, and a `nonce`. The ID token comes straight from the provider's
token endpoint, over TLS, for the client's secret, so — as OpenID Connect
allows — its signature is not checked again; its issuer, audience (`aud`,
and `azp`), expiry, time of issue and nonce are, with a minute's leeway for
clocks. Its email must be confirmed, `email_verified` true: a provider that
does not say so is refused at the first sign-in — Microsoft Entra ID among
them, as it sends `xms_edov`, a domain's owner confirmed, instead. With
`VERITY_OIDC_EMAIL_DOMAINS` set, the email must be confirmed and in one of
its domains; with `VERITY_OIDC_HOSTED_DOMAIN`, the token's `hd` must be
one of its. Both are checked at every sign-in, a first or not, so someone
linked whose email moves to another domain, or whose account is another
Workspace's, is refused too. The `hd` sent to Google at the start is only a
hint to its account chooser; the token's is the one that counts.

A sign-in refused is told why on the sign-in page, in a word — no account,
not confirmed, linked to someone else, an account that signs in with its
password, not one of the organisation's, cancelled at the provider, too
slow, or failed — and nothing more; it is logged as a warning with the
reason, and kept in the audit, naming the email the provider gave.

**To try it** with a provider for nothing: Google — in the Google Cloud
console, an OAuth client of the type *Web application*, with the address
sent back to among its redirect URIs; the issuer is
`https://accounts.google.com`. Or Keycloak, run on a machine of your own:
a client with *Client authentication* on, and its users' emails marked
verified.

**In earnest**, with Google, make the OAuth client in the organisation's
Google Workspace, its app *Internal*, so that only the Workspace's
accounts can use it, and set `VERITY_OIDC_HOSTED_DOMAIN` to the
Workspace's domain. An *External* app — the only kind a personal Google
account can make, and enough to try it — lets any Google account sign in,
and Google answers for an email only where it hosts it, at Gmail or in a
Workspace: of an account made with another address, `email_verified` says
only that whoever made the account held the address then. With the
hosted domain set, every email is the Workspace's own, which it alone
hands out. With another provider, set `VERITY_OIDC_EMAIL_DOMAINS` to the
organisation's domains, those it hands out the addresses of.

## Who asked for what: the audit

Every request to the API by someone signed in, and every try at signing
in, is a row in `mdm_auth.audit`: who asked, how they were known (`session`,
`key`, `ticket`, `sign-in`, or `sso` for single sign-on), where from (the
client's address, as the limit on signing in takes it), the method, path
and query, the status they were answered with, and when. A try that failed names the name tried,
with no user. A ticket's own text is left out of the query kept, and so
are a single sign-on's `code` and `state`.

The row is written before the answer is sent, and an answer whose row
cannot be written is not sent: the request is answered `503`, so no one
reads a member's record without the audit naming them. A change the
request made stands, kept with who made it, as every change is. Rows are
only added: the table refuses an update, a removal or a truncation, even
from the service's own connection. Keeping them only so long — six years,
as HIPAA keeps its records — is the database owner's act: drop the
trigger `audit_kept`, remove the old rows, and make it again.

An admin reads it: `GET /api/audit`, the latest first, a hundred at a time
(`limit`, up to 500), before the row `before`, and only one user's with
`user=`. The web app shows the same on its Audit page, under Access, to an
admin only: a name there shows only that user's rows, and a request for a
master record or a batch links to it. Each request's log line names who
asked, as `user`, and where from, as `from`.

**How the data is laid out** is on the Schema page, under Access, to an
admin only (`GET /api/schema`). It is read from the database each time, so
it is never behind a migration: each table of the `mdm` schemas, in a
column for its area, opens to its columns, their types and its key. A line
joins each column that refers to another table: solid for a foreign key
the database keeps, dashed for one the app keeps itself, which
`schema.lume` lists. The database keeps each of them now
(`migrations/023_links.sql`, and `LINK_KEYS` in `store.lume` for a load):
a problem's record, rule, batch and correction, a merge's masters and
review, an audit row's user. A merge's records, and a steward's contact
choice's, are a list, which a foreign key cannot check, so a trigger refuses
one that names a record that is not there. On a database from before, a
link is checked on the rows already there only when none would break it;
else the migration says how many would, the link checks new rows only, and
nothing is deleted.
A table no area names is shown under Other, so a new one still appears.

## Running it in earnest

**The database's own tables** — users, sessions, keys, the secret tickets
are signed with — are made by the SQL files in `migrations/`, each applied
once, in order, when the service starts (`Db.migrate`). A change is a new file: `002_….sql`. The records'
schema, `mdm`, is made afresh by a load; a new database gets it empty
when the service first starts, so files can be loaded into it.

**In a container**, on Docker or on Fly.io: `Dockerfile` builds the web
app and compiles the service, and the image holds the two and nothing else.
`docker compose up --build` runs it beside a PostgreSQL of its own.
[docs/DEPLOY.md](docs/DEPLOY.md) says how, on each.

**It stops cleanly**: SIGTERM — `docker stop`, a deploy — or Ctrl-C closes
the server, and what it is answering is finished before it exits. Served
beyond this machine, it wants `MDM_SSN_SALT`, a salt for SSNs of its own,
and will not start without one; reached through HTTPS, its session cookie
goes back only that way.

**What it tells a browser**, with every answer: a content security policy
that lets the web app use only its own scripts, styles and fonts, and
nothing from another site (`api.POLICY`); no framing by another site
(`X-Frame-Options: DENY`), no type guessed (`nosniff`), and no address sent
on to another site (`Referrer-Policy: no-referrer`), as a search's address
may hold a name. An answer from the API, which may name a person, is kept
by no cache (`Cache-Control: no-store`). Reached through HTTPS — a proxy in
front saying `X-Forwarded-Proto: https`, as Fly's does — the browser is told
to come back only that way for a year (`Strict-Transport-Security`).

**Many at once** — batches side by side, stewards at once, more than one
instance — change masters one at a time where they meet, as Verity's
staging worker does: a record being added holds its block keys and its id
(`pg_advisory_xact_lock`), so two records of one person sent together are
compared, not made two masters; and every change holds the masters it
changes (`FOR UPDATE`), then the review or merge event, always in that
order. A review decided twice at once is decided once, the second told it
was (409); a record sent twice at once is kept once (409).

**It logs** each request it answers — method, path, status, milliseconds —
and each batch it reads, to standard error. `LUME_LOG=debug` adds the web
app's own files, `LUME_LOG=warning` keeps only what is wrong, and
`LUME_LOG_FORMAT=json` writes JSON lines for a program that reads them.

## A million records

`docs/SCALE.md` is what it does with a million records — loaded afresh in
22 s, and a file into them at 319 rows a second — and how to measure it
again: `lume run -- scale ../verity/test_100k.csv 10 data/people_1m.csv`,
then `lume run -- load data/people_1m.csv` (with `--replace` if the
database holds records already), and `lume run -- batch <file>
<source>` for a file into them.

## Tests

```sh
scripts/test.sh
```

runs the Lume code's tests (Verity's own unit tests among them), builds the
web app, and has the service answer its own client: every route of the API
and the app's pages, as an admin and as a viewer, compared with
`tests/check.expected`. Then `lume run -- race` sends requests at the same
moment, from tasks of their own (`race.lume`): two records of one person,
one record twice, six into one master, a review decided by two stewards, a
record added as its master is merged away, a join undone and unmerged at
once, a policy saved as records join masters, a row of quarantine fixed and
dropped, a batch whose reader stopped taken by two; what came of each is
compared with `tests/race.expected`.

Each loads the records afresh, so the tests use a database of their own,
never `LUME_PG_URL`'s: `VERITY_TEST_PG_URL`'s, or else `verity_lume_test` in
the Docker PostgreSQL above, made the first time. `check` and `race` refuse
a database whose records a test did not load.

GitHub runs the same on every push to `main` and every pull request
(`.github/workflows/test.yml`), as
[docs/DEPLOY.md](docs/DEPLOY.md#the-tests-on-github) says.

## Where it came from

The matching is ported from Verity's `crates/match-rules`: normalizing, the
fuzzy matchers, block keys, and the SOW rules and their weights. It began as
Lume's `examples/mdm/`; `docs/FINDINGS-lume.md` is what porting it taught
Lume, and what it found in Verity.

Verity is under the MIT licence, © 2024 Master Data Management Project, and
so is this. The USPS tables in `usps.lume` are Publication 28's, which is
public domain, as copied by usaddress-scourgify (MIT, © 2018 Green Building
Registry).
