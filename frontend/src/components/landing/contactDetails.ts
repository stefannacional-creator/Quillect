/**
 * The public contact address on the landing page. Change it here, or set
 * NEXT_PUBLIC_CONTACT_EMAIL, without touching any component.
 */
export const CONTACT_EMAIL: string = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "stefannacional@gmail.com";

const SUBJECT = "Quillect";

export const CONTACT_HREF: string = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(SUBJECT)}`;
