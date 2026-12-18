ALTER TABLE "branch_item_stocks" ADD COLUMN "image_key" text;--> statement-breakpoint
ALTER TABLE "branch_item_stocks" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "branch_item_stocks" ADD COLUMN "gallery" jsonb DEFAULT '[]'::jsonb NOT NULL;