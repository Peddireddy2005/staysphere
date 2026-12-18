/** Where each role lands after signing in. */
export const homeFor = (role) => (role === "owner" ? "/owner/dashboard" : role === "admin" ? "/admin/dashboard" : "/resident/dashboard");
