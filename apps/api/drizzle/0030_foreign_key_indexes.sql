CREATE INDEX "contact_organization_links_role_id" ON "contact_organization_links" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "custom_field_definitions_user_list_id" ON "custom_field_definitions" USING btree ("user_list_id");--> statement-breakpoint
CREATE INDEX "locations_color_id" ON "locations" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "organization_kinds_color_id" ON "organization_kinds" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "organizations_kind_id" ON "organizations" USING btree ("kind_id");--> statement-breakpoint
CREATE INDEX "organizations_location_id" ON "organizations" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "roles_color_id" ON "roles" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "user_list_options_color_id" ON "user_list_options" USING btree ("color_id");