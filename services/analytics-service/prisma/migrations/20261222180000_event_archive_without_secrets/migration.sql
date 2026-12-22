-- Plan 91, 1.8-189: the archive kept password-reset links, e-mail codes and invitation tokens as
-- published. The consumer no longer writes them (archivedPayload); this clears the rows it wrote.
UPDATE "event_archive"
SET "payload" = "payload" - ARRAY['resetUrl', 'verificationUrl', 'invitationUrl', 'invitationToken']
WHERE jsonb_typeof("payload") = 'object'
  AND "payload" ?| ARRAY['resetUrl', 'verificationUrl', 'invitationUrl', 'invitationToken'];

UPDATE "event_archive"
SET "payload" = "payload" - 'code'
WHERE "routing_key" = 'auth.email_verification_requested'
  AND jsonb_typeof("payload") = 'object'
  AND "payload" ? 'code';
