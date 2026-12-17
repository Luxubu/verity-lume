# Nicknames

`names.csv` lists English given names and their nicknames, one pair a row:
`full_name,nickname` (`robert,bob`). It seeds the nickname table
(`mdm_config.name_nickname`, migrations/018_name_nickname.sql), which rules
3 and 4 read so that a nickname counts as the same first name. Admins add
pairs to the table, or switch them off, on the Nicknames page; this file is
only where the table starts.

- **Source:** `names.csv` of https://github.com/carltonnorthern/nicknames,
  fetched on 17 December 2026 (sha256 `e6a4e5a55ca5b47a4146dbc118f26c71c63053d4b79ca9659de8e74efb65847e`),
  2,827 rows.
- **Licence:** Apache-2.0, as the project's packages declare
  (`nicknames` on PyPI, `nicknames-curated` on npm). See `LICENSE` and
  `NOTICE`.
- **Cleaned:** folded to lowercase with accents removed; four entries that
  were initials left out; 2,823 pairs.
- **Known gaps:** the list leans towards English and African American given
  names; Spanish, Asian and other names are for admins to add.
