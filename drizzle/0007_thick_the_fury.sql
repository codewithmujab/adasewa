CREATE TABLE "branch_income_targets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"branch_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"target_amount" bigint DEFAULT 0 NOT NULL,
	"notes" text,
	"updated_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"claim_code" varchar(32) NOT NULL,
	"user_id" text NOT NULL,
	"tier_key" varchar(32) NOT NULL,
	"tier_label" varchar(64) NOT NULL,
	"reward_title" varchar(180) NOT NULL,
	"reward_description" text NOT NULL,
	"points_cost" integer NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"customer_note" text,
	"admin_note" text,
	"processed_by" text,
	"processed_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "point_claims_claim_code_unique" UNIQUE("claim_code")
);
--> statement-breakpoint
ALTER TABLE "branch_income_targets" ADD CONSTRAINT "branch_income_targets_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "branch_income_targets" ADD CONSTRAINT "branch_income_targets_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_claims" ADD CONSTRAINT "point_claims_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_claims" ADD CONSTRAINT "point_claims_processed_by_user_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "branch_income_targets_branch_year_uidx" ON "branch_income_targets" USING btree ("branch_id","year");--> statement-breakpoint
CREATE INDEX "branch_income_targets_year_idx" ON "branch_income_targets" USING btree ("year");--> statement-breakpoint
CREATE INDEX "point_claims_user_created_idx" ON "point_claims" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "point_claims_status_created_idx" ON "point_claims" USING btree ("status","created_at");