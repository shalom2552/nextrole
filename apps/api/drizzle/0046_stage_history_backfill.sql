-- Custom SQL migration file, put your code below! --
-- Every Application's Stage is its newest Stage history entry's, so each existing one starts with its present Stage.
-- An Application with entries already got them from an api that ran between 0045 and this file; adding more would double them.
INSERT INTO "application_stage_history" ("application_id", "stage_id", "entered_at")
SELECT "id", "stage_id", "created_at" FROM "applications"
WHERE NOT EXISTS (SELECT 1 FROM "application_stage_history" h WHERE h."application_id" = "applications"."id");
