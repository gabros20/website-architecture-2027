ALTER TABLE "claims" ADD CONSTRAINT "one_at_a_time" EXCLUDE USING gist (
  int4range("thing_id", "thing_id", '[]') WITH &&,
  int4range("unit", "unit", '[]') WITH &&,
  tstzrange("starts", "ends") WITH &&
);--> statement-breakpoint
ALTER TABLE "claims" ADD CONSTRAINT "starts_before_ends" CHECK ("starts" < "ends");
