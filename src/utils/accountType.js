import { getApiUrl } from "../config/api";

export const lookupAccountDetails = async (email) => {
  const response = await fetch(
    getApiUrl("/api/notifications/login-account-type"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    },
  );
  if (!response.ok) {
    throw new Error("Unable to check which account uses this email.");
  }
  const result = await response.json();
  const accountType = result?.accountType;
  if (
    !["admin", "customer", "partner", "conflict", "unknown"].includes(
      accountType,
    )
  ) {
    throw new Error("Unable to check which account uses this email.");
  }
  if (
    result.hasPasswordProvider !== undefined &&
    typeof result.hasPasswordProvider !== "boolean"
  ) {
    throw new Error("Unable to check which account uses this email.");
  }
  return result;
};

export const lookupAccountType = async (email) => {
  const { accountType } = await lookupAccountDetails(email);
  return accountType;
};
