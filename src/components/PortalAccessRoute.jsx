import { Navigate } from "react-router-dom";

const PORTAL_PATHS = {
  admin: "/admin",
  partner: "/partner",
  customer: "/profile",
};

const PortalAccessRoute = ({
  accountAccessError,
  allowedRole,
  authLoading,
  children,
  hasUserProfile,
  isAdmin,
  loginPath = "/account",
  partnerProfile,
  user,
}) => {
  if (authLoading) {
    return (
      <div className="admin-loading-container" role="status">
        Checking account access…
      </div>
    );
  }

  if (accountAccessError) {
    return <p role="alert">{accountAccessError}</p>;
  }

  if (!user) {
    return <Navigate to={loginPath} replace />;
  }

  const role = isAdmin
    ? "admin"
    : partnerProfile
      ? "partner"
      : hasUserProfile
        ? "customer"
        : null;

  if (role !== allowedRole) {
    return <Navigate to={PORTAL_PATHS[role] || "/account"} replace />;
  }

  return children;
};

export default PortalAccessRoute;
