import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { records } from "../copy/records.js";
import { hiringRolesList } from "../option-lists/registry.js";
import { defineLink } from "./links.js";

export const contactApplicationsLink = defineLink({
  slug: "contact-applications",
  sides: { contact: contactType, application: applicationType },
  roleList: hiringRolesList,
  description: records.links.applicationDescription,
});
