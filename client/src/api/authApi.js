import axiosClient from "./axiosClient";

export async function loginUser(email, password) {
  const { data } = await axiosClient.post("/auth/login", {
    email,
    password,
  });
  return data;
}

// Legacy helper used by AuthContext.register(). It signs the user in and
// stores a token, so the registration page must NOT use it. Kept unchanged so
// nothing else breaks.
export async function registerUser(fullName, email, password, role) {
  const { data } = await axiosClient.post("/auth/register", {
    fullName,
    email,
    password,
    role,
  });
  return data;
}

// Registration application. Sends the full payload (name, email, password,
// member type and the role-specific SKIT fields). The caller must not log the
// user in or store any token from the response: new accounts wait for admin
// review. Resolves with the response body; rejects with the axios error.
export async function submitRegistration(payload) {
  const { data } = await axiosClient.post("/auth/register", payload);
  return data;
}

// Corrected details for an account whose status is "needs_changes". Sends
// { email, password, fullName?, ...role fields }; the server puts the account back
// into admin review. It does not log the user in.
export async function resubmitRegistration(payload) {
  const { data } = await axiosClient.post("/auth/resubmit", payload);
  return data;
}

export async function getCurrentUser() {
  const { data } = await axiosClient.get("/auth/me");
  return data;
}

export async function logoutUser() {
  await axiosClient.post("/auth/logout");
}