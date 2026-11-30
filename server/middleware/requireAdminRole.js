export default function requireAdminRole(req, res, next) {
  const role = String(req.admin?.role || "").toUpperCase();
  if (role === "ADMIN" || role === "SUPER_ADMIN") return next();
  return res.status(404).end();
}
