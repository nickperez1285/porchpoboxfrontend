import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import Login from "./Login";
import Register from "./Register";
import PartnerRegister from "./PartnerRegister";

const AccountAccess = () => {
  const [searchParams] = useSearchParams();
  const mode = searchParams.get("mode") === "signup" ? "signup" : "login";
  const role = searchParams.get("role") === "partner" ? "partner" : "customer";

  const linkStyle = (active) => ({
    flex: 1,
    display: "block",
    textAlign: "center",
    padding: "11px 12px",
    borderRadius: 10,
    textDecoration: "none",
    fontWeight: 700,
    fontSize: 14,
    color: active ? "#fff" : "#344054",
    background: active ? "#17202a" : "#f2f4f7",
    border: active ? "1px solid #17202a" : "1px solid #e4e7ec",
  });

  return (
    <>
      <div style={{ maxWidth: 480, margin: "28px auto 0", padding: "0 20px" }}>
        <div style={{ textAlign: "center", fontSize: 13, fontWeight: 700, color: "#344054", marginBottom: 9 }}>Choose how you want to continue</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <Link to="/account" style={linkStyle(mode === "login")}>Log in</Link>
          <Link to="/account?mode=signup&role=customer" style={linkStyle(mode === "signup" && role === "customer")}>Customer sign up</Link>
          <Link to="/account?mode=signup&role=partner" style={linkStyle(mode === "signup" && role === "partner")}>Partner sign up</Link>
        </div>
        {mode === "login" && (
          <p style={{ textAlign: "center", color: "#667085", fontSize: 13, margin: "0 0 10px" }}>
            Use your account email. We'll automatically open your customer or partner portal.
          </p>
        )}
      </div>
      {mode === "login" ? <Login title="Sign in" /> : role === "partner" ? <PartnerRegister /> : <Register />}
    </>
  );
};

export default AccountAccess;
