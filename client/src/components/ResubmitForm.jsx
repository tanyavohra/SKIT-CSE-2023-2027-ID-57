// src/components/ResubmitForm.jsx
// Shown on the login page for an account whose status is "needs_changes".
// Posts the corrected details to POST /auth/resubmit, which puts the account back
// into admin review. The user is NOT logged in by this call.
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { resubmitRegistration } from "../api/authApi";
import {
  ROLE_FIELDS,
  ROLE_FIELD_NAMES,
  ROLE_OPTIONS,
  extractFieldErrors,
  extractUnmatchedErrors,
  validateRoleFields,
} from "../utils/registrationFields";

const ALLOWED_NAMES = new Set([...ROLE_FIELD_NAMES, "fullName", "role"]);

const INPUT_CLASS =
  "w-full h-11 bg-white border rounded-xl text-[#0b1c30] text-sm placeholder:text-[#76777d]/70 outline-none focus:border-[#0051d5] focus:ring-4 focus:ring-[#0051d5]/15 transition-shadow px-3.5";

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5" htmlFor={id}>
        {label}
      </label>
      <div className="relative rounded-xl">{children}</div>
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

export default function ResubmitForm({ email, password, role, note, onSubmitted, onCancel }) {
  // ASSUMPTION (ask Tamnna): the 403 login response for needs_changes includes `role`.
  // Until it does, the user picks the type they registered as.
  const [chosenRole, setChosenRole] = useState(role || "");
  const effectiveRole = role || chosenRole;

  const [values, setValues] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  const setValue = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setFormError("");

    const errors = {};
    if (!effectiveRole) errors.role = "Select the member type you registered as.";
    else Object.assign(errors, validateRoleFields(effectiveRole, values));
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    const payload = { email, password };
    if ((values.fullName || "").trim()) payload.fullName = values.fullName.trim();
    ROLE_FIELDS[effectiveRole].forEach((f) => {
      payload[f.name] = String(values[f.name]).trim();
    });

    setLoading(true);
    try {
      const data = await resubmitRegistration(payload);
      onSubmitted?.(data?.message || "Your details were resubmitted and are pending admin review.");
    } catch (err) {
      const res = err?.response;
      const data = res?.data || {};
      if (!res) {
        setFormError("Can't reach the server. Check your connection and try again. Your details are still filled in.");
      } else if (res.status === 401) {
        setFormError("Your email or password was not accepted. Go back and log in again.");
      } else if (res.status >= 500) {
        setFormError("The server ran into a problem. Please try again in a few minutes.");
      } else {
        const serverErrors = extractFieldErrors(data, ALLOWED_NAMES);
        const unmatched = extractUnmatchedErrors(data, ALLOWED_NAMES);
        setFieldErrors(serverErrors);
        if (unmatched.length) {
          setFormError(`${data.message || "Could not resubmit"} (${unmatched.join("; ")})`);
        } else if (!Object.keys(serverErrors).length) {
          setFormError(data.message || "Could not resubmit your application.");
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const roleFields = effectiveRole ? ROLE_FIELDS[effectiveRole] : [];
  const border = (name) => (fieldErrors[name] ? "border-[#ba1a1a]" : "border-[#c6c6cd]");
  const described = (name) => (fieldErrors[name] ? `${name}-error` : undefined);

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <div>
        <h2 className="text-lg font-bold text-[#0b1c30] tracking-tight">Update your application</h2>
        <p className="text-sm text-[#45464d] mt-1">
          Correct the details below and resubmit. An administrator will review them again.
        </p>
      </div>

      {note && (
        <div className="rounded-xl border border-[#b7791f]/40 bg-[#fff4d6] px-3.5 py-2.5 text-sm text-[#5c3d00]">
          <span className="font-semibold">Note from admin: </span>
          {note}
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="rounded-xl border border-[#ba1a1a]/30 bg-[#ffdad6]/40 px-3.5 py-2.5 text-sm text-[#93000a]"
        >
          {formError}
        </div>
      )}

      <p className="text-xs text-[#76777d]">
        Resubmitting as <span className="font-semibold text-[#0b1c30]">{email}</span>
      </p>

      {!role && (
        <Field id="role" label="I registered as" error={fieldErrors.role}>
          <select
            id="role"
            value={chosenRole}
            onChange={(e) => {
              setChosenRole(e.target.value);
              setFieldErrors({});
            }}
            aria-invalid={!!fieldErrors.role}
            aria-describedby={described("role")}
            className={`${INPUT_CLASS} ${border("role")} pr-10 appearance-none cursor-pointer`}
          >
            <option value="" disabled>
              Select your member type
            </option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-[#76777d]">
            <ChevronDown size={18} />
          </div>
        </Field>
      )}

      <Field id="fullName" label="Full name" error={fieldErrors.fullName} hint="Optional. Leave blank to keep your current name.">
        <input
          id="fullName"
          type="text"
          autoComplete="name"
          value={values.fullName || ""}
          onChange={(e) => setValue("fullName", e.target.value)}
          aria-invalid={!!fieldErrors.fullName}
          aria-describedby={described("fullName")}
          className={`${INPUT_CLASS} ${border("fullName")}`}
        />
      </Field>

      {roleFields.map((f) => (
        <Field key={f.name} id={f.name} label={f.label} error={fieldErrors[f.name]}>
          <input
            id={f.name}
            type="text"
            inputMode={f.year ? "numeric" : undefined}
            maxLength={f.year ? 4 : undefined}
            placeholder={f.placeholder}
            value={values[f.name] || ""}
            onChange={(e) => setValue(f.name, e.target.value)}
            aria-invalid={!!fieldErrors[f.name]}
            aria-describedby={described(f.name)}
            className={`${INPUT_CLASS} ${border(f.name)}`}
          />
        </Field>
      ))}

      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="h-11 flex-1 inline-flex items-center justify-center rounded-xl border border-[#c6c6cd] bg-white text-sm font-semibold text-[#0b1c30] hover:bg-[#eff4ff] disabled:opacity-60"
        >
          Back to login
        </button>
        <button
          type="submit"
          disabled={loading}
          className="h-11 flex-1 inline-flex items-center justify-center rounded-xl bg-black text-sm font-semibold text-white hover:bg-[#131b2e] disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Resubmitting..." : "Resubmit application"}
        </button>
      </div>
    </form>
  );
}