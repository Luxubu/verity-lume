-- The MBI rule's letters as CMS gives them: every letter but B, I, L, O, S
-- and Z. The class 003 made it with, [A-CE-HJ-NPR-TV-Y], took B, L and S
-- and refused D, Q and U: a batch noted a good MBI that has a D, a Q or a
-- U, and passed one with a B, an L or an S. Only the rule as 003 made it
-- changes; one an admin has changed since is left as they keep it.
UPDATE mdm_config.dq_rule
   SET expr = '^[1-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9][AC-HJKMNP-RT-Y][AC-HJKMNP-RT-Y0-9][0-9][AC-HJKMNP-RT-Y]{2}[0-9]{2}$',
       updated_by = 'the migration',
       updated_at = now()
 WHERE code = 'person_mbi_format'
   AND expr = '^[1-9][A-CE-HJ-NPR-TV-Y][A-CE-HJ-NPR-TV-Y0-9][0-9][A-CE-HJ-NPR-TV-Y][A-CE-HJ-NPR-TV-Y0-9][0-9][A-CE-HJ-NPR-TV-Y]{2}[0-9]{2}$';
