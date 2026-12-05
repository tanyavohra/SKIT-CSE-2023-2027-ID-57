// src/utils/registrationFields.js
// Registration field config shared by the registration page and the
// "update and resubmit" form, so the two can never drift apart.
//
// Agreed fields:
//   student: branch + batch year, alumni: branch + graduation year, faculty: department.
// `name` is the JSON key sent to the backend (POST /auth/register, POST /auth/resubmit).

// Member types a user can pick. There is deliberately no admin option.
export const ROLE_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "alumni", label: "Alumni" },
  { value: "faculty", label: "Faculty" },
];

export const ROLE_FIELDS = {
  student: [
    { name: "branch", label: "Branch", placeholder: "e.g. Computer Science" },
    { name: "batchYear", label: "Batch year", placeholder: "e.g. 2023", year: true },
  ],
  alumni: [
    { name: "branch", label: "Branch", placeholder: "e.g. Computer Science" },
    { name: "graduationYear", label: "Graduation year", placeholder: "e.g. 2022", year: true },
  ],
  faculty: [
    { name: "department", label: "Department", placeholder: "e.g. Computer Science" },
  ],
};

export const ROLE_FIELD_NAMES = new Set(
  Object.values(ROLE_FIELDS).flat().map((f) => f.name)
);

// Required + year checks for the role-specific fields only -> { fieldName: message }.
export function validateRoleFields(role, values) {
  const errors = {};
  const maxYear = new Date().getFullYear() + 6;
  (ROLE_FIELDS[role] || []).forEach((f) => {
    const value = String(values[f.name] ?? "").trim();
    if (!value) {
      errors[f.name] = `${f.label} is required.`;
    } else if (f.year && (!/^\d{4}$/.test(value) || +value < 1990 || +value > maxYear)) {
      errors[f.name] = "Enter a valid 4-digit year.";
    }
  });
  return errors;
}

// Backend validation response -> { fieldName: message }, only for names in `allowed`.
// Accepts { errors: { field: "msg" } }, { errors: { field: ["msg"] } } and
// { errors: [{ field, message }] }.
export function extractFieldErrors(data, allowed = ROLE_FIELD_NAMES) {
  const out = {};
  const raw = data?.errors;
  if (!raw) return out;
  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      const key = item?.field ?? item?.path ?? item?.param;
      const msg = item?.message ?? item?.msg;
      if (key && msg && allowed.has(key) && !out[key]) out[key] = msg;
    });
  } else if (typeof raw === "object") {
    Object.entries(raw).forEach(([key, value]) => {
      const msg = Array.isArray(value) ? value[0] : value?.message ?? value;
      if (allowed.has(key) && typeof msg === "string") out[key] = msg;
    });
  }
  return out;
}

// Messages for fields the server complained about that the form doesn't have, so the
// user is never told "fix the highlighted fields" with nothing highlighted.
export function extractUnmatchedErrors(data, allowed = ROLE_FIELD_NAMES) {
  const raw = data?.errors;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  return Object.entries(raw)
    .filter(([key]) => !allowed.has(key))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value[0] : value?.message ?? value}`);
}