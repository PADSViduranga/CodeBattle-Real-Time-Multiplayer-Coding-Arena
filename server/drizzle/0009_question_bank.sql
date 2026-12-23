ALTER TABLE "problems" ADD COLUMN "kind" varchar(10) DEFAULT 'code' NOT NULL;--> statement-breakpoint
ALTER TABLE "problems" ADD COLUMN "content" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
CREATE INDEX "problems_kind_difficulty_idx" ON "problems" USING btree ("kind","difficulty");