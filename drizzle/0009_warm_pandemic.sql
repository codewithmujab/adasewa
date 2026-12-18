ALTER TABLE "rental_orders" ADD COLUMN "stock_deducted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rental_orders" ADD COLUMN "stock_restored_at" timestamp with time zone;