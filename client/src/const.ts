export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// FIDARAR AI uses its own email/password accounts — login is a local page,
// not an external OAuth portal.
export const getLoginUrl = () => "/login";
