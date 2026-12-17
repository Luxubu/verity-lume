#!/usr/bin/env python3
"""Demo data: made-up members of a health plan, as seven of its systems
send them, for trying verity-lume with records that merge.

    python3 scripts/demo_data.py make
        writes data/demo/: a CSV file for each source, and decisions.json

    python3 scripts/demo_data.py load http://127.0.0.1:8080 --user ada
        loads each file as a batch, in order, as a steward does on the
        *Load a file* page, then makes a few steward decisions. The
        password is asked for, or read from VERITY_PASSWORD or from
        --password-file; `--key` (or VERITY_API_KEY) uses an API key
        instead. A service that holds records already is left alone.
        It turns off the data-quality rule `person_ssn_issued` first,
        which an admin may do: see below.

Nobody in it is real. Names are common ones put together at random; birth
dates, Medicare numbers and member ids are random; streets are made up, in
real cities and ZIP codes. SSNs are random too, but of a kind the Social
Security Administration has never issued (group 00, or serial 0000), so
none can be a real person's. The rule `person_ssn_issued` flags such an
SSN, and an SSN flagged is set aside, matched on by no rule: `load` turns
it off, and the app then takes them like any other. `make` writes the same
files every time.

The sources, in the order they are loaded, and what each shows:

- ENROLLMENT, the plan's own members, each a master of their own, with
  the Medicare number (MBI), and the HICN before it, where they have one. Three
  were enrolled twice, under two member ids, and merge by their SSN (rule
  3). Twins, born the same day at one address, go to a steward. Two
  Medicare numbers were keyed wrong (an O for a zero, an S for a five):
  the batch flags them, and sets them aside, so no rule matches on them.
- CLAIMS: a member's carrier, account, group and member id merge them
  (rule 9); those who changed groups merge by the carrier and member id
  and both names (rule 10). Three cards were reissued with a new member id
  and a typo in the name: a steward decides (rule 15). ZIP codes lost
  their leading zero in a spreadsheet: they get it back, noted as fixed.
- PHARMACY, in capitals, merges by the carrier, member id and both names
  (rule 10); a member who married and took a new last name merges by the
  address (rule 6).
- MEDICARE, from CMS, merges by the MBI (rule 4), a name spelt a little
  differently or not; the two keyed wrong at enrollment merge by the
  address (rule 6).
- LEGACY_MA, the plan's older Medicare system, merges by the HICN, the
  number before the MBI (rule 11), whatever address it has kept.
- EHR, a clinic's records, merges by the SSN (rule 3), a Bill for a
  William, a Jim, a Tom and a Mike too: the nickname table says they are one
  first name; a record without an SSN merges by the address (rules 6 and 7).
  A father and son with one name and address stay apart: their birth dates
  and SSNs differ, and no rule joins them. Patients who are not members
  are masters of their own; three rows cannot be read and are held.
- PORTAL, the members' website, has no ids at all: each sign-up merges by
  its address (rule 6), and one exported without its id is held.

Then `load` decides a few reviews, as a steward would: it merges the
three reissued cards, keeps the twins apart, and undoes the merge of a portal sign-up. A master's *Merge tree*
then shows records from up to seven sources, merged by six rules, a
steward's merge, and an undo.
"""

import argparse
import csv
import getpass
import json
import os
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "demo"
SEED = 20261215

FEMALE = list(dict.fromkeys("""
Mary Patricia Jennifer Linda Elizabeth Barbara Susan Jessica Sarah Karen Lisa Nancy Betty Margaret
Sandra Ashley Kimberly Emily Donna Michelle Carol Amanda Melissa Deborah Stephanie Rebecca Sharon
Laura Cynthia Kathleen Amy Angela Shirley Anna Brenda Pamela Emma Nicole Helen Samantha Christine
Rachel Carolyn Janet Maria Catherine Heather Diane Olivia Julie Joyce Victoria Ruth Virginia Lauren
Kelly Christina Joan Evelyn Judith Andrea Hannah Cheryl Martha Teresa Gloria Ann Kathryn Abigail
Sophia Frances Jean Alice Judy Julia Grace Amber Denise Danielle Marilyn Beverly Charlotte Natalie
Doris Kayla Alexis Lori Priya Mei Fatima Yuki Lucia Ngozi Leila Rosa Carmen Elena Sofia Camila
Valeria Kristen Dana Ines Aisha Hana Noor
""".split()))

MALE = list(dict.fromkeys("""
James Robert John Michael David William Richard Joseph Thomas Christopher Charles Daniel Matthew
Anthony Mark Donald Steven Andrew Paul Joshua Kenneth Kevin Brian George Timothy Ronald Jason
Edward Jeffrey Ryan Jacob Gary Nicholas Eric Jonathan Larry Justin Scott Brandon Benjamin Samuel
Gregory Alexander Patrick Frank Raymond Jack Dennis Jerry Tyler Aaron Adam Nathan Henry Zachary
Douglas Peter Kyle Noah Jeremy Walter Christian Keith Roger Terry Austin Sean Gerald Carl Harold
Dylan Arthur Lawrence Jordan Jesse Bruce Gabriel Logan Alan Juan Albert Wayne Randy Vincent Mason
Roy Ralph Russell Bradley Philip Eugene Wei Hiroshi Rahul Omar Kwame Mateo Luis Carlos Malik Tariq
Arjun Minh Diego Femi Kenji
""".split()))

LAST = list(dict.fromkeys("""
Smith Johnson Williams Brown Jones Garcia Miller Davis Rodriguez Martinez Hernandez Lopez Gonzalez
Wilson Anderson Thomas Taylor Moore Jackson Martin Lee Perez Thompson White Harris Sanchez Clark
Ramirez Lewis Robinson Walker Young Allen King Wright Scott Torres Nguyen Hill Flores Green Adams
Nelson Baker Hall Rivera Campbell Mitchell Carter Roberts Gomez Phillips Evans Turner Diaz Parker
Cruz Edwards Collins Stewart Morris Morales Murphy Cook Rogers Gutierrez Ortiz Morgan Cooper
Peterson Bailey Reed Kelly Howard Ramos Kim Cox Ward Richardson Watson Chavez Wood Bennett Gray
Mendoza Ruiz Hughes Price Alvarez Castillo Sanders Patel Myers Long Ross Foster Jimenez Okafor
Nakamura Haddad Kowalski Olsen Schmidt Novak Chen Wang Singh Ali Khan Mensah Delgado Fischer Larsen
Park Tran Vargas Weber Abara Lindqvist
""".split()))

# A first name and one that sounds the same, a letter or two from it: in one
# sound (double metaphone) and within two edits, so rules 3 and 4 merge the
# two in a batch. Teresa and Theresa, or Nicholas and Nicolas, are not in
# one sound, and go to a steward.
SOUNDS_LIKE = {
    "John": "Jon", "Sarah": "Sara", "Ann": "Anne", "Philip": "Phillip", "Alan": "Allan",
    "Brian": "Bryan", "Rebecca": "Rebeca", "Matthew": "Mathew", "Eric": "Erik", "Carl": "Karl",
    "Lindsey": "Lindsay", "Michelle": "Michele", "Kristen": "Kristin", "Catherine": "Katherine",
    "Steven": "Stephen", "Jeffrey": "Jeffery",
}

# What a member goes by: each pair is in the nickname table, so rule 3
# merges the clinic's record by the SSN.
NICKNAMES = {"William": "Bill", "James": "Jim", "Thomas": "Tom", "Michael": "Mike", "Susan": "Sue", "Daniel": "Dan"}

# A typo that keeps the first letter, one edit away: rule 15's "close but
# not the same".
TYPOS = {"Megan": "Megen", "Carla": "Carly", "Diana": "Diane"}

PLACES = [
    ("Boston", "MA", "02134"), ("Cambridge", "MA", "02139"), ("Worcester", "MA", "01609"),
    ("Providence", "RI", "02906"), ("Hartford", "CT", "06106"), ("Newark", "NJ", "07102"),
    ("Chicago", "IL", "60614"), ("Evanston", "IL", "60201"), ("Columbus", "OH", "43215"),
    ("Cleveland", "OH", "44113"), ("Detroit", "MI", "48226"), ("Milwaukee", "WI", "53202"),
    ("Minneapolis", "MN", "55408"), ("Kansas City", "MO", "64111"), ("Denver", "CO", "80205"),
    ("Austin", "TX", "78704"), ("Phoenix", "AZ", "85004"), ("Atlanta", "GA", "30307"),
    ("Raleigh", "NC", "27601"), ("Nashville", "TN", "37203"), ("Portland", "OR", "97214"),
    ("Seattle", "WA", "98103"), ("Sacramento", "CA", "95816"), ("Tampa", "FL", "33606"),
]
STATE_NAMES = {
    "MA": "Massachusetts", "RI": "Rhode Island", "CT": "Connecticut", "NJ": "New Jersey", "IL": "Illinois",
    "OH": "Ohio", "MI": "Michigan", "WI": "Wisconsin", "MN": "Minnesota", "MO": "Missouri", "CO": "Colorado",
    "TX": "Texas", "AZ": "Arizona", "GA": "Georgia", "NC": "North Carolina", "TN": "Tennessee",
    "OR": "Oregon", "WA": "Washington", "CA": "California", "FL": "Florida",
}
STREETS = [
    "Maple", "Cedar", "Willow", "Juniper", "Hawthorne", "Birch", "Linden", "Sycamore", "Chestnut",
    "Magnolia", "Aspen", "Laurel", "Orchard", "Meadow", "Brookside", "Lakeview", "Ridgecrest",
    "Fairview", "Harbor", "Prospect", "Elmwood", "Bayberry", "Foxglove", "Kingfisher",
]
SUFFIXES = [("Street", "St"), ("Avenue", "Ave"), ("Road", "Rd"), ("Drive", "Dr"), ("Lane", "Ln"), ("Court", "Ct"), ("Place", "Pl")]

CARRIER = "HCP"
MEDICARE_ACCOUNT = "MA100"
EMPLOYERS = ["E2001", "E2002", "E2003", "E2004", "E2005", "E2006"]

# MBI letters: CMS issues none of S, L, O, I, B and Z. D, Q and U are left
# out too: the app's format rule refused them until
# migrations/015_mbi_letters.sql, and without them only the two MBIs keyed
# wrong are flagged, by the app from before that migration or after it.
MBI_ALPHA = "ACEFGHJKMNPRTVWXY"
DIGITS = "0123456789"

# Phones: a state's area code, and mobiles from wherever the phone was bought
AREA_CODES = {"WA": "206", "OR": "503", "CA": "415", "MA": "617", "NC": "919", "TX": "512", "IL": "312",
              "NY": "212", "FL": "305", "GA": "404", "CO": "303", "AZ": "602", "MN": "612", "OH": "614",
              "PA": "215", "MI": "313", "VA": "804", "NJ": "201", "TN": "615", "WI": "414",
              "MO": "816", "CT": "860", "RI": "401"}
MOBILE_AREAS = ["206", "425", "503", "617", "646", "312", "415", "919", "512", "305"]
# Domains set aside for examples, so that no address is anyone's
EMAIL_DOMAINS = ["example.com", "example.org", "example.net"]
WORK_DOMAINS = ["work.example", "mail.example.com"]
# A language and how often: most members have none on file but English
LANG_MIX = [("en", 70), ("es", 14), ("zh", 4), ("vi", 3), ("ko", 2), ("tl", 2), ("ru", 2), ("ar", 1),
            ("ht", 1), ("so", 1)]
# How each source writes a language: its name, its native name, a code
LANG_AS = {
    "ENROLLMENT": {"en": "English", "es": "Spanish", "zh": "Chinese", "vi": "Vietnamese", "ko": "Korean",
                   "tl": "Tagalog", "ru": "Russian", "ar": "Arabic", "ht": "Haitian Creole", "so": "Somali"},
    "MEDICARE": {"en": "ENG", "es": "SPA", "zh": "ZHO", "vi": "VIE", "ko": "KOR", "tl": "TGL", "ru": "RUS",
                 "ar": "ARA", "ht": "HAT", "so": "SOM"},
    "EHR": {"en": "English", "es": "Español", "zh": "Mandarin", "vi": "Tiếng Việt", "ko": "한국어",
            "tl": "Filipino", "ru": "Русский", "ar": "Arabic", "ht": "Kreyòl", "so": "Somali"},
}


def contact_cells(g, p, source, show=False):
    """The phone, email and language cells a source has for a person."""
    if p is None:
        return {"ENROLLMENT": ["", ""], "PHARMACY": [""], "MEDICARE": [""], "EHR": ["", "", ""], "PORTAL": ["", ""]}[source]
    c, r = g.contact(p), g.crng
    lang = c["lang"]
    if source == "ENROLLMENT":
        language = LANG_AS["ENROLLMENT"][lang] if lang != "en" or r.random() < 0.5 else ""
        return [g.phone_as(c["home"]) if show or r.random() < 0.85 else "", language]
    if source == "PHARMACY":
        # the number on the prescription: a mobile, mostly
        return [g.phone_as(c["mobile"] if show or r.random() < 0.6 else c["home"]) if show or r.random() < 0.8 else ""]
    if source == "MEDICARE":
        return [LANG_AS["MEDICARE"][lang] if lang != "en" or r.random() < 0.3 else ""]
    if source == "EHR":
        phone = g.phone_as(c["home"]) if show or r.random() < 0.75 else ""
        email = c["email"] if show or r.random() < 0.4 else ""
        language = LANG_AS["EHR"][lang] if lang != "en" or r.random() < 0.2 else ""
        return [phone, email, language]
    if source == "PORTAL":
        # signed up with a work email now and then, and the phone in their hand
        email = c["work"] if show and p.get("showcase", 0) % 2 else c["email"]
        return [email, g.phone_as(c["mobile"]) if show or r.random() < 0.5 else ""]
    raise ValueError(source)


# The sources, in the order they are loaded, each with its file and columns
SOURCES = [
    ("ENROLLMENT", "enrollment.csv",
     ["member_key", "first_name", "last_name", "dob", "ssn", "address", "city", "state", "zip",
      "carrier_id", "account_id", "group_id", "member_id", "mbi", "hicn", "home_phone", "preferred_language"]),
    ("CLAIMS", "claims.csv",
     ["record_id", "first_name", "last_name", "birth_date", "address", "city", "state", "zip_code",
      "carrier", "account", "group", "member"]),
    ("PHARMACY", "pharmacy.csv",
     ["patient_id", "first", "last", "date_of_birth", "carrier_code", "member_id", "street", "city", "state", "zip", "phone"]),
    ("MEDICARE", "medicare.csv",
     ["id", "first_name", "last_name", "dob", "medicare_beneficiary_identifier", "hicn", "address", "city", "state", "zip", "language"]),
    ("LEGACY_MA", "legacy_ma.csv",
     ["id", "first_name", "last_name", "dob", "hic_number", "address", "city", "state", "zip"]),
    ("EHR", "ehr.csv",
     ["mrn", "given_name", "family_name", "birth_date", "ssn", "street_address", "city", "state", "postal_code", "telephone", "email", "primary_language"]),
    ("PORTAL", "portal.csv",
     ["id", "firstname", "lastname", "birthdate", "address", "city", "state", "zipcode", "email_address", "mobile"]),
]


# ---------------------------------------------------------------- the people

class Gen:
    def __init__(self, seed):
        self.rng = random.Random(seed)
        self.crng = random.Random(seed * 7919 + 17)
        self.ssns, self.mbis, self.member_ids, self.ids = set(), set(), set(), set()
        self.first_dob, self.last_dob = set(), set()
        self.addresses = set()
        self.people = []

    def pick(self, xs):
        return self.rng.choice(xs)

    # A person's phones, emails and language. They come from a random
    # generator of their own, so that adding them changes nothing else the
    # demo makes: the same records merge as before, as no rule matches on
    # them. Every phone is a 555-01xx number, set aside for fiction.
    def contact(self, p):
        if "contact" in p:
            return p["contact"]
        r = self.crng
        area = AREA_CODES.get(p["place"][1], "555")
        home = f"{area}5550{r.randint(100, 199)}"
        mobile = f"{r.choice(MOBILE_AREAS)}5550{r.randint(100, 199)}"
        user = f"{p['first']}.{p['last']}".lower().replace(" ", "").replace("'", "")
        email = f"{user}{r.randint(1, 99) if r.random() < 0.4 else ''}@{r.choice(EMAIL_DOMAINS)}"
        work = f"{p['first'][0].lower()}{p['last'].lower().replace(' ', '')}@{r.choice(WORK_DOMAINS)}"
        lang = r.choices(LANG_MIX, weights=[w for _, w in LANG_MIX])[0][0]
        if r.random() < 0.03:
            # typed without its ending, for the email check to find
            email = email.rsplit(".", 1)[0]
        p["contact"] = c = dict(home=home, mobile=mobile, email=email, work=work, lang=lang)
        return c

    def phone_as(self, digits):
        a, b, c = digits[:3], digits[3:6], digits[6:]
        return self.crng.choice([f"({a}) {b}-{c}", f"{a}-{b}-{c}", f"{a}.{b}.{c}", digits, f"1-{a}-{b}-{c}"])

    def ssn(self):
        # One the SSA never issues: group 00, or now and then serial 0000.
        # The app checks only the area (not 000, 666 or 9xx), so it hashes
        # these and matches on them as on any other.
        while True:
            area = self.rng.randint(1, 899)
            if area == 666:
                continue
            group, serial = self.rng.randint(1, 99), self.rng.randint(1, 9999)
            s = f"{area:03d}{group:02d}0000" if group % 10 == 0 else f"{area:03d}00{serial:04d}"
            if s not in self.ssns:
                self.ssns.add(s)
                return s

    def mbi(self):
        r = self.rng
        an = MBI_ALPHA + DIGITS
        while True:
            m = (r.choice("123456789") + r.choice(MBI_ALPHA) + r.choice(an) + r.choice(DIGITS) + r.choice(MBI_ALPHA)
                 + r.choice(an) + r.choice(DIGITS) + r.choice(MBI_ALPHA) + r.choice(MBI_ALPHA) + r.choice(DIGITS) + r.choice(DIGITS))
            if m not in self.mbis:
                self.mbis.add(m)
                return m

    def member_id(self):
        while True:
            m = f"HC{self.rng.randint(1000000, 9999999)}"
            if m not in self.member_ids:
                self.member_ids.add(m)
                return m

    def record_id(self, prefix, digits):
        while True:
            i = f"{prefix}{self.rng.randint(10 ** (digits - 1), 10 ** digits - 1)}"
            if i not in self.ids:
                self.ids.add(i)
                return i

    def born(self, first_year, last_year):
        start = date(first_year, 1, 1)
        return start + timedelta(days=self.rng.randint(0, (date(last_year, 12, 31) - start).days))

    def address(self, place=None):
        while True:
            street = f"{self.rng.randint(12, 9890)} {self.pick(STREETS)} {self.pick(SUFFIXES)[0]}"
            where = place or self.pick(PLACES)
            if (street, where) not in self.addresses:
                self.addresses.add((street, where))
                return street, where

    # A person, with a first name and birth date no one else has (nor a last
    # name and birth date), so that two people are alike only where they
    # are meant to be: twins are, with `unique=False`.
    def person(self, first, last, dob, home, unique=True, **more):
        if unique and ((first, dob) in self.first_dob or (last, dob) in self.last_dob):
            return None
        self.first_dob.add((first, dob))
        self.last_dob.add((last, dob))
        p = dict(first=first, last=last, dob=dob, ssn=self.ssn(), street=home[0], place=home[1],
                 member=None, mbi=None, hicn=None, cases=set())
        p.update(more)
        self.people.append(p)
        return p

    def someone(self, names, last, first_year, last_year, home, taken=(), **more):
        while True:
            first = self.pick(names)
            if first in taken:
                continue
            p = self.person(first, last, self.born(first_year, last_year), home, **more)
            if p:
                return p

    def enroll(self, p, account, group):
        p["member"] = dict(carrier=CARRIER, account=account, group=group, id=self.member_id())
        if account == MEDICARE_ACCOUNT:
            p["mbi"] = self.mbi()
            # on Medicare by 2018, when the HICN was the number
            if p["dob"].year <= 1953:
                p["hicn"] = p["ssn"] + "A"


def population(g):
    """Households of members, and people who are not members."""
    r = g.rng
    # The first names of a household's members, and of an account's members
    # in one ZIP, differ: alike first names at one address, or at one
    # employer in one ZIP, would go to a steward (rules 16 and 15).
    by_account_zip = {}

    def free(names, account, place, taken):
        used = by_account_zip.setdefault((account, place[2]), set())
        return [n for n in names if n not in used and n not in taken]

    def household(kind, size):
        last = g.pick(LAST)
        home = g.address()
        account = MEDICARE_ACCOUNT if kind == "medicare" else g.pick(EMPLOYERS)
        group = g.pick(["PD1", "PD2"]) if kind == "medicare" else g.pick(["G1", "G2"])
        members, taken = [], set()
        for i in range(size):
            child = kind == "family" and i >= 2
            if kind == "medicare":
                years = (1941, 1959)
            elif child:
                years = (2006, 2021)
            else:
                years = (1962, 1999)
            sex = FEMALE if (i % 2 == 0) == (r.random() < 0.5) else MALE
            names = free(sex, account, home[1], taken)
            p = g.someone(names, last, *years, home, minor=child)
            taken.add(p["first"])
            by_account_zip[(account, home[1][2])].add(p["first"])
            g.enroll(p, account, group)
            members.append(p)
        return members

    for _ in range(30):
        household("medicare", 1)
    for _ in range(12):
        household("medicare", 2)
    for _ in range(45):
        household("employer", 1)
    for _ in range(20):
        household("employer", 2)
    for _ in range(14):
        household("family", r.choice([3, 3, 4, 4, 5]))

    # twins: born the same day at one address, Ethan and Evan
    home = g.address(("Columbus", "OH", "43215"))
    born = date(2012, 6, 9)
    for first, years in (("Nora", (1979, 1983)), ("Daniel", (1977, 1981))):
        p = g.someone([first], "Brooks", *years, home)
        g.enroll(p, "E2004", "G2")
    for first in ("Ethan", "Evan"):
        p = g.person(first, "Brooks", born, home, unique=False, minor=True)
        g.enroll(p, "E2004", "G2")
        p["cases"].add("twin")

    # a father and son, one name, one address
    home = g.address(("Milwaukee", "WI", "53202"))
    sr = g.person("Robert", "Hale", date(1955, 3, 14), home)
    g.enroll(sr, MEDICARE_ACCOUNT, "PD1")
    jr = g.person("Robert", "Hale", date(1984, 7, 2), home)
    assert sr and jr, "the father and son clash with someone"
    sr["cases"].add("father")
    jr["cases"].add("junior")

    # patients of the clinic who are not members, and people who signed up
    # on the website before they joined
    for _ in range(20):
        g.someone(g.pick([FEMALE, MALE]), g.pick(LAST), 1950, 2004, g.address(), not_member="ehr")
    for _ in range(6):
        g.someone(g.pick([FEMALE, MALE]), g.pick(LAST), 1960, 2002, g.address(), not_member="portal")


def mark_cases(g):
    """Who is a showcase, a nickname, a typo, ...: chosen among the members."""
    r = g.rng
    members = [p for p in g.people if p["member"] and not p["cases"]]
    medicare = [p for p in members if p["mbi"]]
    adults = [p for p in members if not p.get("minor")]

    def take(pool, n, test=lambda p: True):
        got = [p for p in pool if not p["cases"] and test(p)]
        r.shuffle(got)
        return got[:n]

    # in every source: on Medicare since before the MBI, with a HICN
    for i, p in enumerate(take(medicare, 8, lambda p: p["hicn"])):
        p["cases"].add("showcase")
        p["showcase"] = i + 1
    for p, kind in zip(take(medicare, 2, lambda p: p["hicn"] is None), ("O", "S")):
        p["cases"].add("mbi-keyed-wrong")
        p["mbi_typo"] = kind
    for p in take(adults, 3):
        p["cases"].add("re-enrolled")
    for p in take(adults, 2):
        p["cases"].add("second-mrn")
    for p in take(adults, 1, lambda p: p["first"] in FEMALE and p["mbi"] is None):
        p["cases"].add("married")
        p["new_last"] = r.choice([n for n in LAST if n != p["last"]])

    # Whether another member shares this name and an address, or an account
    # and a ZIP: two such, of one first name, would go to a steward.
    def clashes(p, name):
        for q in g.people:
            if q is p or q["first"] != name:
                continue
            if (q["street"], q["place"]) == (p["street"], p["place"]):
                return True
            if q["member"] and p["member"] and q["member"]["account"] == p["member"]["account"] and q["place"][2] == p["place"][2]:
                return True
        return False

    # names chosen for a case are given to members who have no case yet
    def rename(case, names, n=1, pool=adults):
        for name in names:
            for p in take(pool, n * 20, lambda p: p["mbi"] is None or case == "sounds-like"):
                if (name, p["dob"]) in g.first_dob or clashes(p, name):
                    continue
                g.first_dob.discard((p["first"], p["dob"]))
                p["first"] = name
                g.first_dob.add((name, p["dob"]))
                p["cases"].add(case)
                break

    rename("nickname-ehr", ["William", "James", "Thomas", "Michael"])
    rename("typo-claims", list(TYPOS), pool=[p for p in adults if not p["mbi"]])
    # some names that sound alike, for rules 3 and 4 to merge
    rename("sounds-like", list(SOUNDS_LIKE)[:8], pool=medicare)
    rename("sounds-like", list(SOUNDS_LIKE)[8:], pool=adults)


# ---------------------------------------------------------------- the rows

def street_variant(g, street):
    """The same street, its kind written short or long."""
    for full, short in SUFFIXES:
        if street.endswith(" " + full) and g.rng.random() < 0.5:
            return street[: -len(full)] + short
    return street


def us(d):
    return d.strftime("%m/%d/%Y")


# another group of the same account
OTHER_GROUP = {"G1": "G2", "G2": "G1", "PD1": "PD2", "PD2": "PD1"}


def rows_for(g):
    r = g.rng
    rows = {name: [] for name, _, _ in SOURCES}
    decisions = []
    held = []

    def say(p, name=None):
        return name or p["first"]

    members = [p for p in g.people if p["member"]]
    for p in members:
        c, (city, state, zip_) = p["cases"], p["place"]
        m = p["member"]
        show = "showcase" in c

        # ENROLLMENT
        mbi = p["mbi"]
        if "mbi-keyed-wrong" in c:
            # an O for a zero or an S for a five, where the MBI has one, or
            # put where it shows: CMS never issues either letter
            i = next((k for k, ch in enumerate(mbi) if ch == ("0" if p["mbi_typo"] == "O" else "5")), 3)
            mbi = mbi[:i] + p["mbi_typo"] + mbi[i + 1:]
        ssn = p["ssn"]
        rows["ENROLLMENT"].append([m["id"], p["first"], p["last"], p["dob"].isoformat(), f"{ssn[:3]}-{ssn[3:5]}-{ssn[5:]}",
                                   p["street"], city, state, zip_, m["carrier"], m["account"], m["group"], m["id"], mbi or "",
                                   p["hicn"] or ""] + contact_cells(g, p, "ENROLLMENT", show))
        if "re-enrolled" in c:
            # an earlier membership, under another member id and group, at
            # an address before this one
            old_street, (ocity, ostate, ozip) = g.address()
            old_id = g.member_id()
            rows["ENROLLMENT"].append([old_id, p["first"], p["last"], p["dob"].isoformat(), f"{ssn[:3]}-{ssn[3:5]}-{ssn[5:]}",
                                       old_street, ocity, ostate, ozip, m["carrier"], m["account"],
                                       OTHER_GROUP[m["group"]], old_id, "", ""] + contact_cells(g, p, "ENROLLMENT"))

        # CLAIMS: most members
        if show or "typo-claims" in c or "twin" in c or r.random() < 0.72:
            zip_claims = zip_.lstrip("0") if zip_.startswith("0") else zip_
            group, member_id, first = m["group"], m["id"], p["first"]
            if "typo-claims" in c:
                first, member_id = TYPOS[p["first"]], g.member_id()
            elif not show and r.random() < 0.1:
                group = OTHER_GROUP[group]
            rows["CLAIMS"].append([g.record_id("C", 7), first, p["last"], p["dob"].isoformat(), p["street"], city, state,
                                   zip_claims, m["carrier"], m["account"], group, member_id])
            if "typo-claims" in c:
                decisions.append({"merge": f"CLAIMS-{rows['CLAIMS'][-1][0]}", "who": f"{p['first']} {p['last']}",
                                  "reason": f"Same person: a new card and member id, and {first} is a typo for {p['first']} (demo)"})

        # PHARMACY: capitals, US dates, no account or group
        if show or "married" in c or (not p.get("minor") and r.random() < 0.5) or r.random() < 0.2:
            first, last = p["first"], p["last"]
            if "married" in c:
                last = p["new_last"]
            with_address = show or "married" in c or r.random() < 0.7
            rows["PHARMACY"].append([g.record_id("RX", 7), first.upper(), last.upper(), us(p["dob"]), m["carrier"], m["id"],
                                     p["street"].upper() if with_address else "", city.upper() if with_address else "",
                                     state if with_address else "", zip_ if with_address else ""]
                                    + contact_cells(g, p, "PHARMACY", show))
            rid = f"PHARMACY-{rows['PHARMACY'][-1][0]}"
            if "married" in c:
                decisions.append({"merge": rid, "who": f"{p['first']} {p['last']}",
                                  "reason": f"Same person: she married, and the pharmacy has her new last name, {last.title()} (demo)"})

        # MEDICARE, from CMS, and the plan's older Medicare system
        if p["mbi"]:
            first = p["first"]
            if "sounds-like" in c and first in SOUNDS_LIKE:
                first = SOUNDS_LIKE[first]
            rows["MEDICARE"].append([g.record_id("BENE", 6), first, p["last"], p["dob"].isoformat(), p["mbi"], p["hicn"] or "",
                                     p["street"], city, state, zip_] + contact_cells(g, p, "MEDICARE"))
            if "mbi-keyed-wrong" in c:
                decisions.append({"merge": f"MEDICARE-{rows['MEDICARE'][-1][0]}", "who": f"{p['first']} {p['last']}",
                                  "reason": f"Same person: the MBI was keyed at enrollment with an {p['mbi_typo']}; CMS has it right (demo)"})
        if p["hicn"]:
            moved = not show and r.random() < 0.3
            street, (ocity, ostate, ozip) = g.address() if moved else (p["street"], p["place"])
            rows["LEGACY_MA"].append([g.record_id("L", 6), p["first"], p["last"], us(p["dob"]), p["hicn"],
                                      street, ocity, STATE_NAMES[ostate], ozip])

        # EHR: the clinic's patients
        sounds = "sounds-like" in c and not p["mbi"]
        nick = "nickname-ehr" in c
        if show or sounds or nick or "second-mrn" in c or "twin" in c or "father" in c or r.random() < 0.55:
            first = SOUNDS_LIKE[p["first"]] if sounds else NICKNAMES[p["first"]] if nick else p["first"]
            sure = show or sounds or nick or "second-mrn" in c or "twin" in c or "father" in c
            ssn = "" if (not sure and r.random() < 0.13) else p["ssn"]
            rows["EHR"].append([g.record_id("MRN", 6), first, p["last"], us(p["dob"]), ssn,
                                street_variant(g, p["street"]), city, state, zip_] + contact_cells(g, p, "EHR", show))
            if "second-mrn" in c:
                rows["EHR"].append([g.record_id("MRN", 6), p["first"], p["last"], us(p["dob"]), p["ssn"],
                                    p["street"], city, state, zip_] + contact_cells(g, p, "EHR"))

        # PORTAL: adults who signed up
        if show or (not p.get("minor") and r.random() < 0.07):
            first = p["first"]
            rows["PORTAL"].append([g.record_id("U", 6), first, p["last"], p["dob"].isoformat(),
                                   street_variant(g, p["street"]), city, state, zip_] + contact_cells(g, p, "PORTAL", show))
            if show and p["showcase"] <= 6:
                decisions.append({"merge": f"PORTAL-{rows['PORTAL'][-1][0]}", "who": f"{p['first']} {p['last']}",
                                  "reason": "Same person: the portal sign-up has the member's name, birth date and address (demo)",
                                  "showcase": p["showcase"]})

    for p in g.people:
        if p["member"]:
            continue
        city, state, zip_ = p["place"]
        if p.get("not_member") == "ehr" or "junior" in p["cases"]:
            rows["EHR"].append([g.record_id("MRN", 6), p["first"], p["last"], us(p["dob"]), p["ssn"], p["street"], city, state, zip_]
                               + contact_cells(g, p, "EHR"))
        if p.get("not_member") == "portal":
            rows["PORTAL"].append([g.record_id("U", 6), p["first"], p["last"], p["dob"].isoformat(), p["street"], city, state, zip_]
                                  + contact_cells(g, p, "PORTAL"))

    # rows a batch cannot keep: a 30th of February, a state that is none, a
    # birth date to come, and a sign-up exported without its id
    for why, fix in (("no such date", lambda row: row.__setitem__(3, "02/30/1971")),
                     ("no such state", lambda row: row.__setitem__(7, "XX")),
                     ("born in the future", lambda row: row.__setitem__(3, "04/17/2031"))):
        p = g.someone(g.pick([FEMALE, MALE]), g.pick(LAST), 1950, 2000, g.address(), not_member="held")
        city, state, zip_ = p["place"]
        row = [g.record_id("MRN", 6), p["first"], p["last"], us(p["dob"]), p["ssn"], p["street"], city, state, zip_] + contact_cells(g, None, "EHR")
        fix(row)
        rows["EHR"].append(row)
        held.append(f"EHR-{row[0]}: {why}")
    p = g.someone(g.pick([FEMALE, MALE]), g.pick(LAST), 1960, 2000, g.address(), not_member="held")
    city, state, zip_ = p["place"]
    rows["PORTAL"].append(["", p["first"], p["last"], p["dob"].isoformat(), p["street"], city, state, zip_] + contact_cells(g, None, "PORTAL"))
    held.append(f"PORTAL, {p['first']} {p['last']}: no id")

    # the twins kept apart
    twin = next(p for p in g.people if p["first"] == "Evan" and "twin" in p["cases"])
    decisions.append({"separate": f"ENROLLMENT-{twin['member']['id']}", "who": "Ethan and Evan Brooks, twins"})
    # and the first portal merge undone
    first = next(d for d in decisions if d.get("showcase") == 1)
    decisions.append({"undo": first["merge"], "who": first["who"],
                      "reason": "Merged too soon: the member has not confirmed this portal account is theirs (demo)"})

    # each source's rows in an order of their own, as a file would have them
    for name in rows:
        r.shuffle(rows[name])
    return rows, decisions, held


def make(_args):
    g = Gen(SEED)
    population(g)
    mark_cases(g)
    rows, decisions, held = rows_for(g)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, file, columns in SOURCES:
        with open(OUT / file, "w", newline="") as f:
            w = csv.writer(f, lineterminator="\n")
            w.writerow(columns)
            w.writerows(rows[name])
    showcase = [{"name": f"{p['first']} {p['last']}", "record": f"ENROLLMENT-{p['member']['id']}"}
                for p in sorted((p for p in g.people if "showcase" in p["cases"]), key=lambda p: p["showcase"])]
    with open(OUT / "decisions.json", "w") as f:
        json.dump({"decisions": decisions, "showcase": showcase, "held": held}, f, indent=2)
        f.write("\n")
    total = sum(len(v) for v in rows.values())
    print(f"{len(g.people)} people, {total} rows, in {OUT.relative_to(ROOT)}:")
    for name, file, _ in SOURCES:
        print(f"  {file:16} {name:11} {len(rows[name]):4} rows")
    print(f"  decisions.json   {len(decisions)} decisions, {len(showcase)} showcase members, {len(held)} rows held")


# ---------------------------------------------------------------- loading

class Service:
    def __init__(self, url, key=None):
        self.url = url.rstrip("/")
        self.key = key
        self.cookie = None

    def ask(self, method, path, body=None, content_type="application/json"):
        headers = {"Accept": "application/json"}
        if self.key:
            headers["X-API-Key"] = self.key
        if self.cookie:
            headers["Cookie"] = self.cookie
        data = None
        if body is not None:
            data = body if isinstance(body, bytes) else json.dumps(body).encode()
            headers["Content-Type"] = content_type
        req = urllib.request.Request(self.url + "/api" + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                text = resp.read().decode()
                set_cookie = resp.headers.get_all("Set-Cookie") or []
        except urllib.error.HTTPError as e:
            text = e.read().decode()
            try:
                text = json.loads(text).get("error", text)
            except ValueError:
                pass
            raise SystemExit(f"{method} /api{path}: {e.code} {text}")
        for c in set_cookie:
            name, _, rest = c.partition("=")
            if name.strip() == "verity_session":
                self.cookie = "verity_session=" + rest.split(";")[0]
        return json.loads(text) if text else None

    def upload(self, path):
        boundary = "demo" + uuid.uuid4().hex
        head = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{path.name}"\r\n'
                "Content-Type: text/csv\r\n\r\n").encode()
        body = head + path.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
        return self.ask("POST", "/uploads", body, f"multipart/form-data; boundary={boundary}")


# The rule that flags an SSN the SSA never issues (migrations/016_quality.sql).
# The demo's SSNs are all such, so that none is a real person's: with the
# rule on, each would be set aside, matched on by no rule.
ISSUED_RULE = "person_ssn_issued"
RULE_FIELDS = ["code", "field", "check", "expr", "severity", "source", "active", "description"]


def demo_rules(s):
    rules = s.ask("GET", "/dq-rules")
    for r in rules:
        if r["code"] == ISSUED_RULE and r["active"]:
            try:
                s.ask("PUT", f"/dq-rules/{ISSUED_RULE}", {**{k: r.get(k) for k in RULE_FIELDS}, "active": False})
            except SystemExit as e:
                raise SystemExit(f"{e}\nthe demo's SSNs are ones the SSA never issues, and {ISSUED_RULE} would set each aside: "
                                 "load it as an admin, or have one turn that rule off on the Data quality page")
            print(f"turned {ISSUED_RULE} off: the demo's SSNs are ones the SSA never issues, so that none is a real person's")


def every_review(s):
    out, offset = [], 0
    while True:
        page = s.ask("GET", f"/reviews?limit=100&offset={offset}")
        out += page["reviews"]
        offset += len(page["reviews"])
        if not page["reviews"] or offset >= page["total"]:
            return out


def load(args):
    files = json.loads((OUT / "decisions.json").read_text())
    key = args.key or os.environ.get("VERITY_API_KEY")
    s = Service(args.url, key)
    if not key:
        if args.password_file:
            password = Path(args.password_file).read_text().strip()
        else:
            password = os.environ.get("VERITY_PASSWORD") or getpass.getpass(f"{args.user}'s password: ")
        who = s.ask("POST", "/login", {"username": args.user, "password": password})
        print(f"signed in to {s.url} as {who.get('username', args.user)} ({who.get('role', '?')})")
    try:
        before = s.ask("GET", "/summary")
        if before["records"]:
            raise SystemExit(f"{s.url} holds {before['records']} records already: the demo is loaded into a service with none")
        demo_rules(s)

        print("loading, a batch for each source:")
        for name, file, columns in SOURCES:
            up = s.upload(OUT / file)
            mapping = up["mapping"]
            missing = [c for c in columns if c not in mapping.values()]
            if missing:
                raise SystemExit(f"{file}: no field took the columns {missing}")
            batch = s.ask("POST", "/batches", {"upload": up["upload"], "source": name, "mapping": mapping})
            started = time.time()
            while batch["state"] == "reading":
                if time.time() - started > 600:
                    raise SystemExit(f"{file}: still reading after ten minutes")
                time.sleep(0.5)
                batch = s.ask("GET", f"/batches/{batch['id']}")
            if batch["state"] != "done":
                raise SystemExit(f"{file}: the batch {batch['state']}: {batch.get('error')}")
            print(f"  {name:11} {batch['rows']:4} rows: {batch['new_masters']:3} new masters, {batch['merged']:3} merged, "
                  f"{batch['for_review']:3} for a steward, {batch['noted']} noted, {batch['quarantined']} held")

        if not args.no_decisions:
            print("deciding, as a steward:")
            reviews = every_review(s)
            for d in files["decisions"]:
                if "undo" in d:
                    # the merge that took the record in, a steward's or a rule's
                    found = s.ask("GET", "/merges?limit=5&q=" + urllib.parse.quote(d["undo"]))["merges"]
                    if not found:
                        raise SystemExit(f"no merge took in {d['undo']}")
                    s.ask("POST", f"/merges/{found[0]['event']['id']}/undo", {"reason": d["reason"]})
                    print(f"  undid      the merge of {d['undo']} ({d['who']})")
                    continue
                record = d.get("merge") or d.get("separate")
                review = next((v for v in reviews if record in (v["a"]["id"], v["b"]["id"])), None)
                if review is None and "merge" in d:
                    # rules 6 and 7 merge on their own: a pair a steward was to
                    # merge may have been merged by its rule already
                    took = s.ask("GET", "/merges?kind=auto&limit=5&q=" + urllib.parse.quote(record))["merges"]
                    if took:
                        print(f"  merged     {record} ({d['who']}), {took[0]['event']['rule'][:6]}, by its rule")
                        continue
                if review is None:
                    raise SystemExit(f"no review has {record} ({d['who']})")
                if "merge" in d:
                    s.ask("POST", f"/reviews/{review['id']}", {"decision": "merge", "reason": d["reason"]})
                    print(f"  merged     {record} ({d['who']}), {review['rule'][:6]}")
                else:
                    s.ask("POST", f"/reviews/{review['id']}", {"decision": "separate"})
                    print(f"  kept apart {record} ({d['who']}), {review['rule'][:6]}")
                reviews = [v for v in reviews if v["id"] != review["id"]]

        after = s.ask("GET", "/summary")
        print(f"now {after['records']} records in {after['masters']} masters, {after['open_reviews']} reviews open, "
              f"{after['decided']} decided")
        print("merges by rule: " + ", ".join(f"{c['name']} {c['count']}" for c in after["by_rule"]))
        print("masters to look at, each with records from every source:")
        for sc in files["showcase"]:
            found = s.ask("GET", "/masters?limit=5&q=" + urllib.parse.quote(sc["name"]))
            ids = [m["id"] for m in found.get("masters", [])]
            print(f"  {sc['name']:22} {s.url}/masters/{ids[0]}/tree" if ids else f"  {sc['name']}: not found")
    finally:
        if s.cookie:
            s.ask("POST", "/logout")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="what", required=True)
    sub.add_parser("make", help="write data/demo/").set_defaults(run=make)
    lp = sub.add_parser("load", help="load data/demo/ into a running service")
    lp.add_argument("url", help="the service, as http://127.0.0.1:8080")
    lp.add_argument("--user", help="a steward or an admin")
    lp.add_argument("--password-file", help="a file holding the user's password")
    lp.add_argument("--key", help="an API key, in place of a user")
    lp.add_argument("--no-decisions", action="store_true", help="load the files and decide nothing")
    lp.set_defaults(run=load)
    args = ap.parse_args()
    if args.what == "load" and not (args.user or args.key or os.environ.get("VERITY_API_KEY")):
        ap.error("load wants --user, or --key")
    args.run(args)


if __name__ == "__main__":
    main()
