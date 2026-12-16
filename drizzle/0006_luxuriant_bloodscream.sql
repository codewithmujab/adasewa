CREATE TABLE "user_carts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"branch_id" uuid,
	"start_date" varchar(10) NOT NULL,
	"end_date" varchar(10) NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company_settings" ADD COLUMN "cms_config" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "rental_orders" ADD COLUMN "promo_restored_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "phone" varchar(40);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "emergency_phone" varchar(40);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "delivery_region" varchar(64);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "delivery_address" text;--> statement-breakpoint
ALTER TABLE "user_carts" ADD CONSTRAINT "user_carts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_carts" ADD CONSTRAINT "user_carts_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "point_transactions_order_type_uidx" ON "point_transactions" USING btree ("order_id","type") WHERE "order_id" IS NOT NULL AND "type" IN ('earn_return', 'refund_cancel');