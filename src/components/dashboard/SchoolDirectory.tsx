
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type School = {
  id: string;
  pinCode: string;
  schoolName: string;
  schoolAddress: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  createdAt: string;
};

type SchoolRequest = {
  id: string;
  pinCode: string;
  schoolName: string;
  schoolAddress: string | null;
  requestNote: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

type SchoolData = {
  postalCode: string | null;
  school: School | null;
  requests: SchoolRequest[];
  message?: string;
};

type SchoolForm = {
  schoolName: string;
  schoolAddress: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  requestNote: string;
};

const initialForm: SchoolForm = {
  schoolName: "",
  schoolAddress: "",
  contactName: "",
  contactPhone: "",
  contactEmail: "",
  requestNote: "",
};

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusClasses(status: SchoolRequest["status"]) {
  if (status === "APPROVED") {
    return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
  }

  if (status === "REJECTED") {
    return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300";
  }

  return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
}

export default function SchoolDirectory() {
  const [data, setData] = useState<SchoolData | null>(null);
  const [form, setForm] = useState<SchoolForm>(initialForm);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadSchoolData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/dashboard/school", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || result.message || "Unable to load school information.");
      }

      setData(result as SchoolData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load school information."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSchoolData();
  }, [loadSchoolData]);

  function updateField(field: keyof SchoolForm, value: string) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function submitRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.schoolName.trim()) {
      setError("Please enter the school name.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch("/api/dashboard/school", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          schoolName: form.schoolName.trim(),
          schoolAddress: form.schoolAddress.trim(),
          contactName: form.contactName.trim(),
          contactPhone: form.contactPhone.trim(),
          contactEmail: form.contactEmail.trim(),
          requestNote: form.requestNote.trim(),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || result.message || "Unable to submit school request."
        );
      }

      setForm(initialForm);
      setSuccess(
        result.message || "Your school request has been submitted successfully."
      );

      await loadSchoolData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit school request."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const hasPendingRequest =
    data?.requests.some((request) => request.status === "PENDING") ?? false;

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
          Loading school information...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-yellow-50 p-6 dark:border-purple-800 dark:from-purple-950/40 dark:to-pink-950/20">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          School Directory
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Find your registered school or request that a school be added for
          your postal code.
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-300"
        >
          {success}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Your Registered Postal Code
        </h2>

        {data?.postalCode ? (
          <div className="mt-3 inline-flex items-center rounded-lg bg-orange-50 px-4 py-2 text-lg font-bold tracking-wider text-orange-700 dark:bg-purple-950/40 dark:text-purple-300">
            {data.postalCode}
          </div>
        ) : (
          <div className="mt-3 rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            Your postal code is not available in your profile. Please update
            your postal code in your account profile before requesting a
            school.
          </div>
        )}

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          School availability is determined using the postal code saved in
          your account profile.
        </p>
      </section>

      {data?.school && (
        <section className="rounded-2xl border border-green-200 bg-green-50 p-6 dark:border-green-800 dark:bg-green-950/20">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Your Available School
            </h2>
            <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800 dark:bg-green-900/40 dark:text-green-300">
              Approved
            </span>
          </div>

          <h3 className="mt-4 text-xl font-bold text-green-800 dark:text-green-300">
            {data.school.schoolName}
          </h3>

          {data.school.schoolAddress && (
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
              {data.school.schoolAddress}
            </p>
          )}

          <div className="mt-4 grid gap-3 text-sm text-slate-700 dark:text-slate-300 sm:grid-cols-2">
            <p>
              <span className="font-semibold">Postal Code:</span>{" "}
              {data.school.pinCode}
            </p>

            {data.school.contactName && (
              <p>
                <span className="font-semibold">Contact Person:</span>{" "}
                {data.school.contactName}
              </p>
            )}

            {data.school.contactPhone && (
              <p>
                <span className="font-semibold">Phone:</span>{" "}
                {data.school.contactPhone}
              </p>
            )}

            {data.school.contactEmail && (
              <p>
                <span className="font-semibold">Email:</span>{" "}
                {data.school.contactEmail}
              </p>
            )}
          </div>
        </section>
      )}

      {!data?.school && hasPendingRequest && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/20">
          <h2 className="font-semibold text-amber-900 dark:text-amber-300">
            School Request Under Review
          </h2>
          <p className="mt-2 text-sm text-amber-800 dark:text-amber-200">
            You already have a pending school request for this postal code.
            Please wait for the administrator to review it.
          </p>
        </section>
      )}

      {!data?.school &&
        !hasPendingRequest &&
        data?.postalCode && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              Request a School
            </h2>

            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              If your school is not listed, submit its details for
              administrator approval.
            </p>

            <form onSubmit={submitRequest} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="schoolName"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  School Name *
                </label>
                <input
                  id="schoolName"
                  type="text"
                  required
                  maxLength={150}
                  value={form.schoolName}
                  onChange={(event) =>
                    updateField("schoolName", event.target.value)
                  }
                  placeholder="Enter school name"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                />
              </div>

              <div>
                <label
                  htmlFor="schoolAddress"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  School Address
                </label>
                <textarea
                  id="schoolAddress"
                  required
                  rows={3}
                  maxLength={500}
                  value={form.schoolAddress}
                  onChange={(event) =>
                    updateField("schoolAddress", event.target.value)
                  }
                  placeholder="Enter complete school address"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="contactName"
                    className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Contact Person
                  </label>
                  <input
                    id="contactName"
                  required
                    type="text"
                    maxLength={100}
                    value={form.contactName}
                    onChange={(event) =>
                      updateField("contactName", event.target.value)
                    }
                    placeholder="Contact person name"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contactPhone"
                    className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    Contact Phone
                  </label>
                  <input
                    id="contactPhone"
                  required
                    type="tel"
                    maxLength={30}
                    value={form.contactPhone}
                    onChange={(event) =>
                      updateField("contactPhone", event.target.value)
                    }
                    placeholder="Contact phone number"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="contactEmail"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Contact Email
                </label>
                <input
                  id="contactEmail"
                  required
                  type="email"
                  maxLength={254}
                  value={form.contactEmail}
                  onChange={(event) =>
                    updateField("contactEmail", event.target.value)
                  }
                  placeholder="school@example.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                />
              </div>

              <div>
                <label
                  htmlFor="requestNote"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Additional Information
                </label>
                <textarea
                  id="requestNote"
                  required
                  rows={3}
                  maxLength={1000}
                  value={form.requestNote}
                  onChange={(event) =>
                    updateField("requestNote", event.target.value)
                  }
                  placeholder="Any additional information for the administrator"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-500 dark:focus:ring-purple-900"
                />
              </div>

              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                Your request will be submitted for postal code{" "}
                <strong>{data.postalCode}</strong>. You cannot change the
                postal code from this form.
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-purple-600 dark:hover:bg-purple-700 sm:w-auto"
              >
                {submitting ? "Submitting Request..." : "Submit School Request"}
              </button>
            </form>
          </section>
        )}

      {data?.requests && data.requests.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Your School Request History
          </h2>

          <div className="mt-4 space-y-4">
            {data.requests.map((request) => (
              <article
                key={request.id}
                className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-slate-900 dark:text-white">
                      {request.schoolName}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      PIN: {request.pinCode} · Submitted{" "}
                      {formatDate(request.createdAt)}
                    </p>
                  </div>

                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClasses(
                      request.status
                    )}`}
                  >
                    {request.status}
                  </span>
                </div>

                {request.schoolAddress && (
                  <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                    {request.schoolAddress}
                  </p>
                )}

                {request.requestNote && (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                    <strong>Your note:</strong> {request.requestNote}
                  </p>
                )}

                {request.adminNote && (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    <strong>Administrator response:</strong>{" "}
                    {request.adminNote}
                  </div>
                )}

                {request.reviewedAt && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Reviewed on {formatDate(request.reviewedAt)}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void loadSchoolData()}
          disabled={loading}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Refresh School Information
        </button>
      </div>
    </div>
  );
}
