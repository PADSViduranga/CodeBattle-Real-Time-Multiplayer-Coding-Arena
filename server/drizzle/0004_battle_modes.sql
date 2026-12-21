ALTER TABLE "matches" ADD COLUMN "mode" varchar(16) DEFAULT 'quick' NOT NULL;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player1_score" integer;--> statement-breakpoint
ALTER TABLE "matches" ADD COLUMN "player2_score" integer;