// src/pages/Register.jsx
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  UserPlus,
  User,
  Mail,
  KeyRound,
  Eye,
  EyeOff,
  GraduationCap,
  ChevronDown,
  Clock,
} from "lucide-react";
import Logo from "../components/Logo";
import { submitRegistration } from "../api/authApi";

/* -------------------------------------------------------------------------
 * API CONTRACT ASSUMPTIONS: confirm each of these with Tamanna.
 * Everything that depends on the backend's naming lives in this block, so a
 * mismatch is a one-line change here.
 * ---------------------------------------------------------------------- */

// Member types the user can pick. There is deliberately no admin option.
const ROLE_OPTIONS = [
  { value: "student", label: "Student" },
  { value: "alumni", label: "Alumni" },
  { value: "faculty", label: "Faculty" },
];

// Extra fields per member type, as agreed for registration:
//   student: branch + batch year, alumni: branch + graduation year, faculty: department.
// `name` is the JSON key sent to the backend.
const ROLE_FIELDS = {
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

// Backend response status values we react to (see assumptions list).
const STATUS_PENDING = "pending_review";
const STATUS_NEEDS_CHANGES = "needs_changes";

/* ---------------------------------------------------------------------- */

const BASE_FIELDS = ["fullName", "email", "password", "role"];
const ALL_FIELD_NAMES = new Set([
  ...BASE_FIELDS,
  ...Object.values(ROLE_FIELDS).flat().map((f) => f.name),
]);

const INPUT_CLASS =
  "w-full h-11 bg-white border rounded-xl text-[#0b1c30] text-sm placeholder:text-[#76777d]/70 outline-none focus:border-[#0051d5] focus:ring-4 focus:ring-[#0051d5]/15 transition-shadow";

// Turns a backend validation response into { fieldName: message }.
// Accepts { errors: { field: "msg" } }, { errors: [{ field, message }] }
// or { errors: { field: ["msg"] } }.
function extractFieldErrors(data) {
  const out = {};
  const raw = data?.errors;
  if (!raw) return out;
  if (Array.isArray(raw)) {
    raw.forEach((item) => {
      const key = item?.field ?? item?.path ?? item?.param;
      const msg = item?.message ?? item?.msg;
      if (key && msg && ALL_FIELD_NAMES.has(key) && !out[key]) out[key] = msg;
    });
  } else if (typeof raw === "object") {
    Object.entries(raw).forEach(([key, value]) => {
      const msg = Array.isArray(value) ? value[0] : value?.message ?? value;
      if (ALL_FIELD_NAMES.has(key) && typeof msg === "string") out[key] = msg;
    });
  }
  return out;
}

// Messages for fields the server complained about that this form doesn't have
// (e.g. the server asks for something the form doesn't collect). Shown in the banner
// so the user is never left with "fix the highlighted fields" and nothing highlighted.
function extractUnmatchedErrors(data) {
  const raw = data?.errors;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  return Object.entries(raw)
    .filter(([key]) => !ALL_FIELD_NAMES.has(key))
    .map(([key, value]) => `${key}: ${Array.isArray(value) ? value[0] : value?.message ?? value}`);
}

function validate(form) {
  const errors = {};
  if (!form.fullName.trim()) errors.fullName = "Enter your full name.";
  if (!form.email.trim()) errors.email = "Enter your email.";
  else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errors.email = "Enter a valid email address.";
  if (!form.password) errors.password = "Create a password.";
  else if (form.password.length < 8) errors.password = "Password must be at least 8 characters.";
  if (!form.role) {
    errors.role = "Select your member type.";
    return errors;
  }
  const maxYear = new Date().getFullYear() + 6;
  ROLE_FIELDS[form.role].forEach((f) => {
    const value = (form[f.name] || "").trim();
    if (!value) {
      errors[f.name] = `${f.label} is required.`;
    } else if (f.year && (!/^\d{4}$/.test(value) || +value < 1990 || +value > maxYear)) {
      errors[f.name] = "Enter a valid 4-digit year.";
    }
  });
  return errors;
}

function Field({ id, label, error, icon, children, hint }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5" htmlFor={id}>
        {label}
      </label>
      <div className="relative rounded-xl">
        {icon && (
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#76777d]">
            {icon}
          </div>
        )}
        {children}
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-xs text-[#93000a] mt-1.5">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-[#76777d] mt-1.5">{hint}</p>
      )}
    </div>
  );
}

const emptyForm = () => ({
  fullName: "",
  email: "",
  password: "",
  role: "",
  ...Object.fromEntries(
    Object.values(ROLE_FIELDS).flat().map((f) => [f.name, ""])
  ),
});

export default function Register() {
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [needsInfo, setNeedsInfo] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(null); // { email, message }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    setNeedsInfo("");

    const errors = validate(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    // Only send the fields that belong to the chosen member type.
    const payload = {
      fullName: form.fullName.trim(),
      email: form.email.trim(),
      password: form.password,
      role: form.role,
    };
    ROLE_FIELDS[form.role].forEach((f) => {
      payload[f.name] = form[f.name].trim();
    });

    setLoading(true);
    try {
      const data = await submitRegistration(payload);
      // Never log the user in or keep a token from this response.
      const status = data?.status ?? data?.user?.status;

      if (status === STATUS_PENDING) {
        setSubmitted({ email: payload.email, message: data?.message || "" });
      } else if (status === STATUS_NEEDS_CHANGES) {
        setNeedsInfo(
          data?.message || "An admin needs more information before reviewing your application."
        );
        setFieldErrors(extractFieldErrors(data));
      } else {
        // Do not claim success we can't confirm.
        setFormError(
          "The server accepted the request but did not confirm that your application is pending review. Please contact the administrator before registering again."
        );
      }
    } catch (err) {
      const res = err?.response;
      if (!res) {
        setFormError("Can't reach the server. Check your connection and try again. Your details are still filled in.");
      } else {
        const data = res.data || {};
        const serverFieldErrors = extractFieldErrors(data);
        if (res.status === 409) {
          serverFieldErrors.email = serverFieldErrors.email || "An account with this email already exists. Try logging in instead.";
        }
        setFieldErrors(serverFieldErrors);
        const unmatched = extractUnmatchedErrors(data);

        if (data.status === STATUS_NEEDS_CHANGES || data.code === "more_info_needed") {
          setNeedsInfo(data.message || "An admin needs more information before reviewing your application.");
        } else if (res.status >= 500) {
          setFormError("The server ran into a problem. Please try again in a few minutes.");
        } else if (unmatched.length > 0) {
          setFormError(`${data.message || "Registration could not be completed"} (${unmatched.join("; ")})`);
        } else if (!Object.keys(serverFieldErrors).length) {
          setFormError(data.message || "Could not submit your application.");
        } else if (res.status !== 409 && data.message) {
          setFormError(data.message);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const roleFields = form.role ? ROLE_FIELDS[form.role] : [];
  const describedBy = (name) => (fieldErrors[name] ? `${name}-error` : undefined);
  const borderFor = (name) => (fieldErrors[name] ? "border-[#ba1a1a]" : "border-[#c6c6cd]");

  return (
    <div className="min-h-screen flex flex-col bg-[#f8f9ff]">
      {/* Header */}
      <header className="w-full bg-white border-b border-[#c6c6cd]/40 sticky top-0 z-50">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2 hover:opacity-90 transition-opacity">
            <Logo size={32} />
            <span className="font-bold tracking-tight text-[#0b1c30] text-base">Alumni Connect</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-sm text-[#45464d] hidden sm:inline">Already have an account?</span>
            <Link
              to="/login"
              className="inline-flex items-center justify-center px-4 py-1.5 text-sm font-semibold text-[#0051d5] bg-[#eff4ff] hover:bg-[#e5eeff] transition-colors rounded-xl border border-[#c6c6cd]/30 active:scale-[0.99]"
            >
              Log in
            </Link>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 flex items-center justify-center px-4 py-12 md:py-20 relative">
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            backgroundImage: "radial-gradient(#d3e4fe 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative w-full max-w-[460px] bg-white rounded-2xl border border-[#c6c6cd]/50 shadow-sm p-6 sm:p-10">
          {submitted ? (
            /* Confirmation: no login, no redirect to protected pages */
            <div className="text-center" role="status">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#eff4ff] border border-[#c6c6cd]/30 mb-3 text-[#0051d5]">
                <Clock size={20} />
              </div>
              <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">Pending admin review</h1>
              <p className="text-sm text-[#45464d] mt-2">
                {submitted.message ||
                  "Your application has been submitted. An administrator will review it before your account is activated."}
              </p>
              <p className="text-sm text-[#45464d] mt-3">
                Application for <span className="font-semibold text-[#0b1c30]">{submitted.email}</span>. You can't log
                in until it is approved. Once it has been reviewed, log in with this email to see the result.
              </p>
              <Link
                to="/login"
                className="w-full h-11 mt-6 inline-flex items-center justify-center text-sm font-semibold text-white bg-black hover:bg-[#131b2e] transition-all rounded-xl shadow-sm active:scale-[0.99]"
              >
                Go to login
              </Link>
            </div>
          ) : (
            <>
              <div className="text-center mb-8">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#eff4ff] border border-[#c6c6cd]/30 mb-3 text-[#0051d5]">
                  <UserPlus size={20} />
                </div>
                <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">Apply for an account</h1>
                <p className="text-sm text-[#45464d] mt-1">
                  New accounts are reviewed by an administrator before they are activated.
                </p>
              </div>

              {needsInfo && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-[#b7791f]/40 bg-[#fff4d6] px-3.5 py-2.5 text-sm text-[#5c3d00]"
                >
                  <p className="font-semibold">More information needed</p>
                  <p>{needsInfo}</p>
                </div>
              )}

              {formError && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 px-3.5 py-2.5 text-sm text-[#93000a]"
                >
                  {formError}
                </div>
              )}

              <form className="space-y-4" onSubmit={handleSubmit} noValidate>
                <Field id="fullName" label="Full Name" error={fieldErrors.fullName} icon={<User size={18} />}>
                  <input
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Jane Doe"
                    value={form.fullName}
                    onChange={handleChange}
                    aria-invalid={!!fieldErrors.fullName}
                    aria-describedby={describedBy("fullName")}
                    className={`${INPUT_CLASS} ${borderFor("fullName")} pl-10 pr-3.5`}
                  />
                </Field>

                <Field id="email" label="Email" error={fieldErrors.email} icon={<Mail size={18} />}>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="jane@company.com"
                    value={form.email}
                    onChange={handleChange}
                    aria-invalid={!!fieldErrors.email}
                    aria-describedby={describedBy("email")}
                    className={`${INPUT_CLASS} ${borderFor("email")} pl-10 pr-3.5`}
                  />
                </Field>

                <Field id="role" label="I am a" error={fieldErrors.role} icon={<GraduationCap size={18} />}>
                  <select
                    id="role"
                    name="role"
                    value={form.role}
                    onChange={handleChange}
                    aria-invalid={!!fieldErrors.role}
                    aria-describedby={describedBy("role")}
                    className={`${INPUT_CLASS} ${borderFor("role")} pl-10 pr-10 appearance-none cursor-pointer ${
                      form.role ? "text-[#0b1c30]" : "text-[#76777d]/70"
                    }`}
                  >
                    <option value="" disabled>
                      Select your member type
                    </option>
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.value} value={r.value} className="text-[#0b1c30]">
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#76777d]">
                    <ChevronDown size={18} />
                  </div>
                </Field>

                {/* Role-specific SKIT identity / education fields */}
                {roleFields.map((f) => (
                  <Field key={f.name} id={f.name} label={f.label} error={fieldErrors[f.name]}>
                    <input
                      id={f.name}
                      name={f.name}
                      type="text"
                      inputMode={f.year ? "numeric" : undefined}
                      maxLength={f.year ? 4 : undefined}
                      placeholder={f.placeholder}
                      value={form[f.name]}
                      onChange={handleChange}
                      aria-invalid={!!fieldErrors[f.name]}
                      aria-describedby={describedBy(f.name)}
                      className={`${INPUT_CLASS} ${borderFor(f.name)} px-3.5`}
                    />
                  </Field>
                ))}

                <Field
                  id="password"
                  label="Password"
                  error={fieldErrors.password}
                  icon={<KeyRound size={18} />}
                  hint="Must be at least 8 characters."
                >
                  <input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={handleChange}
                    aria-invalid={!!fieldErrors.password}
                    aria-describedby={describedBy("password")}
                    className={`${INPUT_CLASS} ${borderFor("password")} pl-10 pr-10`}
                  />
                  <button
                    type="button"
                    aria-label="Toggle password visibility"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-[#76777d] hover:text-[#0b1c30] transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </Field>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-11 mt-1 inline-flex items-center justify-center text-sm font-semibold text-white bg-black hover:bg-[#131b2e] transition-all rounded-xl shadow-sm active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? "Submitting..." : "Submit application"}
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}