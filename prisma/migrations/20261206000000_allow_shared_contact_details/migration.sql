DROP INDEX IF EXISTS public."User_email_key";
DROP INDEX IF EXISTS public."User_phoneE164_key";
ALTER TABLE public."AuthOtpChallenge" ADD COLUMN IF NOT EXISTS "username" TEXT;
