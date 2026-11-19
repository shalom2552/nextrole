import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { records } from "../copy/records.js";
import { rolesList } from "../option-lists/registry.js";
import { defineLink } from "./links.js";

export const contactOrganizationsLink = defineLink({
  slug: "contact-organizations",
  sides: { contact: contactType, organization: organizationType },
  roleList: rolesList,
  description: records.links.organizationDescription,
});
