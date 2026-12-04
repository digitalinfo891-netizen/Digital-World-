CREATE OR REPLACE FUNCTION "prevent_binary_placement_mutation"()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Binary placements are permanent and cannot be deleted.';
  END IF;
  IF NEW."userId" IS DISTINCT FROM OLD."userId"
     OR NEW."parentId" IS DISTINCT FROM OLD."parentId"
     OR NEW."position" IS DISTINCT FROM OLD."position"
     OR NEW."depth" IS DISTINCT FROM OLD."depth" THEN
    RAISE EXCEPTION 'Binary placement cannot be changed after creation.';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER "BinaryPlacement_immutable"
BEFORE UPDATE OR DELETE ON "BinaryPlacement"
FOR EACH ROW
EXECUTE FUNCTION "prevent_binary_placement_mutation"();
