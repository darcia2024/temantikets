import { cache } from "react";
import { DEFAULT_SETTINGS, getSettings } from "./settings";

/** Settings for public pages. They must still open when the database does not answer. */
export const siteSettings = cache(() => getSettings().catch(() => DEFAULT_SETTINGS));

/** Contact details and service rules, as the owner set them. */
export const siteInfo = async () => (await siteSettings()).business;
