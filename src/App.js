import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
} from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import MainPage from "./components/MainPage";
import Login from "./components/Login";
import Register from "./components/Register";
import AccountAccess from "./components/AccountAccess";
import Contact from "./components/Contact";
import ForgotPassword from "./components/ForgotPassword";
import UserTermsPage from "./components/UserTermsPage";
import PartnerTermsPage from "./components/PartnerTermsPage";
import TermsIndex from "./components/TermsIndex";
import About from "./components/About";
import HowItWorks from "./components/HowItWorks";
import Footer from "./components/Footer";
import { auth, db } from "./firebase";
import "./App.css";

const Customers = lazy(() => import("./components/CustomerList"));
const OneTimeProduct = lazy(() => import("./components/OneTimeProduct"));
const Partners = lazy(() => import("./components/Partners"));
const Profile = lazy(() => import("./components/Profile"));
const EditProfile = lazy(() => import("./components/EditProfile"));
const UserSettings = lazy(() => import("./components/UserSettings"));
const PartnerProfile = lazy(() => import("./components/PartnerProfile"));
const PartnerRegister = lazy(() => import("./components/PartnerRegister"));
const PartnerEditProfile = lazy(() =>
  import("./components/PartnerEditProfile"),
);
const PartnerRegistrationPending = lazy(() =>
  import("./components/PartnerRegistrationPending"),
);
const PackageCheckIn = lazy(() => import("./components/PackageCheckIn"));
const PartnerActivityLog = lazy(() =>
  import("./components/PartnerActivityLog"),
);
const Admin = lazy(() => import("./components/Admin"));
const AdminLogin = lazy(() => import("./components/AdminLogin"));
const AdminPartnerView = lazy(() => import("./components/AdminPartnerView"));
const AdminActivityLog = lazy(() => import("./components/AdminActivityLog"));
const AdminPayoutsPage = lazy(() => import("./components/AdminPayoutsPage"));
const CheckoutSuccess = lazy(() => import("./components/CheckoutSuccess"));
const CheckoutCancel = lazy(() => import("./components/CheckoutCancel"));
const ReferralForm = lazy(() => import("./components/ReferralForm"));
const PlansPage = lazy(() => import("./components/PlansPage"));
const PackageHistoryPage = lazy(() =>
  import("./components/PackageHistoryPage"),
);
const PartnerOnboarding = lazy(() => import("./components/PartnerOnboarding"));
const PorchPiracyReport = lazy(() =>
  import("./components/PorchPiracyReport"),
);
const PorchPiratesGuide = lazy(() =>
  import("./components/PorchPiratesGuide"),
);
const PorchSafetyScore = lazy(() =>
  import("./components/PorchSafetyScore"),
);
const PartnerInfoPage = lazy(() => import("./components/PartnerInfoPage"));
const PartnerPage = lazy(() => import("./components/PartnerPage"));


const HeaderIcon = ({ name }) => {
  const common = {
    width: 21,
    height: 21,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    focusable: "false",
  };

  switch (name) {
    case "how":
      return <svg {...common}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h7" /></svg>;
    case "pricing":
      return <svg {...common}><path d="M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>;
    case "partners":
      return <svg {...common}><path d="m8 12 2.2 2.2a2 2 0 0 0 2.8 0l4-4" /><path d="m3 8 4-4 4 3-4 4zM21 8l-4-4-4 3 4 4z" /><path d="m7 13-2 2 3 3 2-2M17 13l2 2-3 3-2-2" /></svg>;
    case "partner-portal":
      return <svg {...common}><path d="M3 10.5 4.5 4h15L21 10.5" /><path d="M4 10.5a2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2.5 2.5 0 0 0 5 0 2 2 0 0 0 2-2" /><path d="M5 13v7h14v-7M9 20v-5h6v5" /></svg>;
    case "login":
      return <svg {...common}><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></svg>;
    case "signup":
      return <svg {...common}><circle cx="9" cy="8" r="4" /><path d="M2.5 21a6.5 6.5 0 0 1 13 0M19 8v6M16 11h6" /></svg>;
    case "logout":
      return <svg {...common}><path d="M14 17l5-5-5-5M19 12H8" /><path d="M12 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6" /></svg>;
    default:
      return null;
  }
};

const Header = ({ authLoading, isAdmin, user, userStatus, partnerProfile }) => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const location = useLocation();
  const hideAuthLinks = [
    "/account",
    "/login",
    "/partner/login",
    "/vendor/login",
    "/admin/login",
  ].includes(location.pathname);
  const isPartnerArea =
    location.pathname.startsWith("/partner") ||
    location.pathname.startsWith("/vendor") ||
    location.pathname === "/become-a-partner";
  const loginPath = "/account";
  const signupPath = isPartnerArea ? "/account?mode=signup&role=partner" : "/account?mode=signup&role=customer";
  const alternateLoginPath = "/account";
  const alternateLoginLabel = "Sign in";
  const primaryLink = {
    to: user ? (partnerProfile ? "/partner" : "/profile") : "/login",
    label: user
      ? partnerProfile
        ? isMobile
          ? "Partner"
          : "Partner Portal"
        : "Profile"
      : "Login",
  };
  const onPrimaryRoute = !!user && location.pathname === primaryLink.to;

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  const navLink = (to, label, icon, className = "header-link") => (
    <Link to={to} className={className} aria-label={label} title={label} data-tooltip={label}>
      <span className="mobile-nav-icon"><HeaderIcon name={icon} /></span>
      <span className="desktop-nav-label">{label}</span>
    </Link>
  );

  return (
    <header className="app-header">
      <div className="header-top">
        <div className="header-logo-wrap">
          <Link to="/" className="header-logo-link" aria-label="Porch P.O. Box home">
            <img
              src="/logo.webp"
              alt="Porch P.O. Box"
              width="300"
              height="300"
              decoding="async"
              className="header-logo"
            />
            <span className="header-logo-name">Porch P.O. Box</span>
          </Link>
        </div>
        {!authLoading && !hideAuthLinks && (
          <nav className="header-nav" aria-label="Main navigation">
            {navLink("/how-it-works", "How it Works", "how")}
            {navLink("/plans", "Pricing", "pricing")}
            {isAdmin && navLink("/admin", "Admin", "partners")}
            {user ? (
              <>
                {!onPrimaryRoute &&
                  navLink(
                    primaryLink.to,
                    primaryLink.label,
                    partnerProfile ? "partner-portal" : "login",
                  )}
                {navLink(alternateLoginPath, alternateLoginLabel, "login")}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="header-logout-btn"
                  aria-label="Logout"
                  title="Logout"
                  data-tooltip="Logout"
                >
                  <span className="mobile-nav-icon"><HeaderIcon name="logout" /></span>
                  <span className="desktop-nav-label">Logout</span>
                </button>
              </>
            ) : (
              <>
                {navLink(loginPath, "Login", "login")}
                {navLink(alternateLoginPath, alternateLoginLabel, "login")}
                {navLink(signupPath, "Sign Up", "signup", "header-signup-btn")}
              </>
            )}
          </nav>
        )}
      </div>
    </header>
  );
};

// import AdminCreateUser from "./components/AdminCreateUser";
function App() {
  const [user, setUser] = useState(null);
  const [userStatus, setUserStatus] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [partnerProfile, setPartnerProfile] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const loadPartnerProfile = async (currentUser) => {
    if (!currentUser) {
      setPartnerProfile(null);
      return;
    }

    try {
      const partnerDoc = await getDoc(doc(db, "partners", currentUser.uid));
      setPartnerProfile(
        partnerDoc.exists()
          ? { id: partnerDoc.id, uid: currentUser.uid, ...partnerDoc.data() }
          : null,
      );
    } catch (error) {
      console.error("Error loading partner profile:", error);
      setPartnerProfile(null);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);

      if (!currentUser) {
        setUserStatus("");
        setIsAdmin(false);
        setPartnerProfile(null);
        setAuthLoading(false);
        return;
      }

      try {
        const userDoc = await getDoc(doc(db, "users", currentUser.uid));
        const userData = userDoc.exists() ? userDoc.data() : {};
        setUserStatus(userData.status || "");
        setIsAdmin(userData.isAdmin === true);
        await loadPartnerProfile(currentUser);
        // Never auto-show the pref location modal — it gets set automatically on first check-in
      } finally {
        setAuthLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  return (
    <>
      <BrowserRouter>
        <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <Header
          authLoading={authLoading}
          isAdmin={isAdmin}
          user={user}
          userStatus={userStatus}
          partnerProfile={partnerProfile}
        />

        <Suspense
          fallback={
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: "40vh",
                color: "#667085",
                fontSize: 14,
              }}
            >
              Loading…
            </div>
          }
        >
        <Routes>
          <Route path="/vendor" element={<Navigate to="/partner" replace />} />
          <Route path="/account" element={<AccountAccess />} />
          <Route
            path="/vendor/login"
            element={<Navigate to="/account" replace />}
          />
          <Route
            path="/vendor/register"
            element={<Navigate to="/account?mode=signup&role=partner" replace />}
          />
          <Route
            path="/vendor/pending"
            element={<Navigate to="/partner/pending" replace />}
          />
          <Route
            path="/vendor/profile"
            element={<Navigate to="/partner/profile" replace />}
          />
          <Route
            path="/vendor/profile/edit"
            element={<Navigate to="/partner/profile/edit" replace />}
          />
          <Route
            path="/vendor/package-check-in"
            element={<Navigate to="/partner/package-check-in" replace />}
          />
          <Route
            path="/partner"
            element={
              <Partners
                user={user}
                partnerProfile={partnerProfile}
                authLoading={authLoading}
              />
            }
          />
          <Route
            path="/partner/login"
            element={<Login title="Partner Login" redirectTo="/partner" />}
          />
          <Route path="/partner/register" element={<Navigate to="/account?mode=signup&role=partner" replace />} />
          <Route
            path="/partner/pending"
            element={<PartnerRegistrationPending />}
          />
          <Route
            path="/partner/profile"
            element={
              user && partnerProfile ? (
                <PartnerProfile user={user} partnerProfile={partnerProfile} />
              ) : (
                <Navigate to="/partner/login" replace />
              )
            }
          />
          <Route
            path="/partner/profile/edit"
            element={
              user && partnerProfile ? (
                <PartnerEditProfile
                  user={user}
                  partnerProfile={partnerProfile}
                />
              ) : (
                <Navigate to="/partner/login" replace />
              )
            }
          />
          <Route
            path="/partner/activity-log"
            element={
              user && partnerProfile && partnerProfile.approved ? (
                <PartnerActivityLog partnerProfile={partnerProfile} />
              ) : (
                <Navigate to="/partner" replace />
              )
            }
          />
          <Route
            path="/partner/package-check-in"
            element={
              user && partnerProfile && partnerProfile.approved ? (
                <PackageCheckIn
                  user={user}
                  partnerProfile={partnerProfile}
                  onPackagesCheckedIn={() => loadPartnerProfile(user)}
                />
              ) : (
                <Navigate to="/partner" replace />
              )
            }
          />
          <Route path="/partner/:partnerId" element={<PartnerInfoPage />} />
          <Route path="/login" element={<Navigate to="/account" replace />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/register" element={<Navigate to="/account?mode=signup&role=customer" replace />} />
          <Route
            path="/profile"
            element={
              user ? <Profile user={user} /> : <Navigate to="/login" replace />
            }
          />
          <Route
            path="/profile/settings"
            element={
              user ? (
                <UserSettings user={user} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/profile/edit"
            element={
              user ? (
                <EditProfile user={user} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route
            path="/profile/packages"
            element={
              user ? (
                <PackageHistoryPage user={user} />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          {/* <Route path="/admin/create-user" element={<AdminCreateUser />} /> */}
          <Route
            path="/customers"
            element={
              user &&
              ((partnerProfile && partnerProfile.approved) || isAdmin) ? (
                <Customers />
              ) : (
                <Navigate to="/partner" replace />
              )
            }
          />
          <Route
            path="/admin/login"
            element={
              authLoading ? (
                <div className="admin-loading-container">
                  <h2>Admin Login</h2>
                  <p>Checking session...</p>
                </div>
              ) : isAdmin ? (
                <Navigate to="/admin" replace />
              ) : (
                <AdminLogin />
              )
            }
          />
          <Route
            path="/admin"
            element={
              authLoading ? (
                <div className="admin-loading-container">
                  <h2>Admin</h2>
                  <p>Checking admin access...</p>
                </div>
              ) : isAdmin ? (
                <Admin />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
          <Route
            path="/admin/activity-log"
            element={
              isAdmin ? (
                <AdminActivityLog />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
          <Route
            path="/admin/partner/:partnerId"
            element={
              isAdmin ? (
                <AdminPartnerView />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
          <Route
            path="/admin/payouts"
            element={
              isAdmin ? (
                <AdminPayoutsPage />
              ) : (
                <Navigate to="/admin/login" replace />
              )
            }
          />
          <Route
            path="/quickcheckout"
            element={<OneTimeProduct user={user} />}
          />
          <Route
            path="/checkout/success"
            element={<CheckoutSuccess user={user} authLoading={authLoading} />}
          />
          <Route path="/checkout/cancel" element={<CheckoutCancel />} />
          <Route path="/onboarding" element={<PartnerOnboarding />} />
          <Route path="/about" element={<About />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/become-a-partner" element={<PartnerPage />} />
          <Route path="/porch-piracy-report" element={<PorchPiracyReport />} />
          <Route path="/stop-porch-pirates" element={<PorchPiratesGuide />} />
          <Route path="/porch-safety-score" element={<PorchSafetyScore />} />
          <Route path="/terms" element={<TermsIndex />} />
          <Route path="/terms/user" element={<UserTermsPage />} />
          <Route path="/terms/partner" element={<PartnerTermsPage />} />

          <Route
            path="/"
            element={<MainPage user={user} userStatus={userStatus} partnerProfile={partnerProfile} />}
          />
          <Route path="/contact" element={<Contact />} />
          <Route path="/referrals" element={<ReferralForm />} />
          <Route path="/plans" element={<PlansPage user={user} />} />

          {/* <Route path="/one-time-product" element={<OneTimeProduct />} /> */}
        </Routes>
        </Suspense>
        <Footer />
        </div>
      </BrowserRouter>
    </>
  );
}

export default App;
