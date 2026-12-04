
"use client";

import { useEffect, useState } from "react";

type Destination = {
  id: string;
  label: string;
  enabled: boolean;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

type DestinationType = "qr" | "upi" | "bep20" | "polygon";

type DestinationConfig = {
  qr: Destination[];
  upi: Destination[];
  bep20: Destination[];
  polygon: Destination[];
};

const EMPTY_DESTINATIONS: DestinationConfig = {
  qr: [],
  upi: [],
  bep20: [],
  polygon: [],
};

const SECTIONS: {
  key: DestinationType;
  title: string;
  description: string;
}[] = [
  {
    key: "qr",
    title: "QR Code Payments",
    description: "Upload multiple INR payment QR codes.",
  },
  {
    key: "upi",
    title: "UPI Payments",
    description: "Configure multiple UPI IDs and payee names.",
  },
  {
    key: "bep20",
    title: "USDT - BEP20",
    description: "BNB Smart Chain wallet addresses only.",
  },
  {
    key: "polygon",
    title: "USDT - Polygon",
    description: "Polygon network wallet addresses only.",
  },
];

export default function SettingsForm() {
  const [price, setPrice] = useState("");
  const [enabled, setEnabled] = useState(false);

  const [usdtPrice, setUsdtPrice] = useState("");
  const [usdtEnabled, setUsdtEnabled] = useState(false);

  const [destinations, setDestinations] =
    useState<DestinationConfig>(EMPTY_DESTINATIONS);

  const [configured, setConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await fetch("/api/admin/settings");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load settings.");
        }

        setPrice(
          data.membershipPriceInr == null
            ? ""
            : String(data.membershipPriceInr)
        );

        setEnabled(data.membershipEnabled);
        setConfigured(data.configured);

        setUsdtPrice(
          data.membershipPriceUsdt == null
            ? ""
            : String(data.membershipPriceUsdt)
        );

        setUsdtEnabled(data.membershipUsdtEnabled);

        setDestinations({
          qr: data.destinations?.qr ?? [],
          upi: data.destinations?.upi ?? [],
          bep20: data.destinations?.bep20 ?? [],
          polygon: data.destinations?.polygon ?? [],
        });
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Loading failed."
        );
      } finally {
        setLoading(false);
      }
    }

    void loadSettings();
  }, []);

  function addDestination(type: DestinationType) {
    const destination: Destination = {
      id: crypto.randomUUID(),
      label: "",
      enabled: true,
      ...(type === "qr" ? { imageUrl: "" } : {}),
      ...(type === "upi"
        ? { upiId: "", payeeName: "" }
        : {}),
      ...(type === "bep20" || type === "polygon"
        ? { address: "" }
        : {}),
    };

    setDestinations((previous) => ({
      ...previous,
      [type]: [...previous[type], destination],
    }));
  }

  function updateDestination(
    type: DestinationType,
    id: string,
    changes: Partial<Destination>
  ) {
    setDestinations((previous) => ({
      ...previous,
      [type]: previous[type].map((item) =>
        item.id === id ? { ...item, ...changes } : item
      ),
    }));
  }

  function deleteDestination(
    type: DestinationType,
    id: string
  ) {
    setDestinations((previous) => ({
      ...previous,
      [type]: previous[type].filter((item) => item.id !== id),
    }));
  }

  async function uploadQr(
    event: React.ChangeEvent<HTMLInputElement>,
    destinationId: string
  ) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      setMessage("Only JPG, PNG and WEBP images are allowed.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage("QR image must not exceed 5 MB.");
      event.target.value = "";
      return;
    }

    setUploadingId(destinationId);
    setMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/admin/upload-qr", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "QR upload failed.");
      }

      updateDestination("qr", destinationId, {
        imageUrl: data.imageUrl,
      });

      setMessage("QR image uploaded successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Upload failed."
      );
    } finally {
      setUploadingId("");
      event.target.value = "";
    }
  }

  async function saveSettings(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSaving(true);
    setMessage("");

    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          membershipPriceInr: Number(price),
          membershipEnabled: enabled,
          membershipPriceUsdt: Number(usdtPrice),
          membershipUsdtEnabled: usdtEnabled,
          destinations,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to save settings.");
      }

      setConfigured(true);
      setMessage("All payment settings saved successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Saving failed."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 p-8 text-slate-600 dark:text-slate-300 shadow">
        Loading platform settings...
      </div>
    );
  }

  const inputClass =
    "w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-4 py-3 text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 dark:focus:border-blue-400 placeholder:text-slate-400 dark:placeholder:text-slate-500";

  const cardClass =
    "rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm";

  return (
    <form onSubmit={saveSettings} className="space-y-6">

      {/* INR MEMBERSHIP */}

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Lifetime Membership - INR
        </h2>

        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Price applicable to QR Code and UPI membership payments.
        </p>

        <label className="mt-5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Membership Price (INR)
        </label>

        <input
          type="number"
          min="0.01"
          max="10000000"
          step="0.01"
          required
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className={`${inputClass} mt-2 max-w-md text-xl font-bold`}
        />

        <label className="mt-5 flex items-center gap-3">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
            className="h-5 w-5 accent-blue-600"
          />
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Enable INR membership payments
          </span>
        </label>

        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
          {configured
            ? "INR membership pricing is configured."
            : "INR membership pricing has not been configured."}
        </p>
      </section>

      {/* USDT MEMBERSHIP */}

      <section className={cardClass}>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Lifetime Membership - USDT
        </h2>

        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Separate fixed USDT membership price. No INR conversion.
        </p>

        <label className="mt-5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Membership Price (USDT)
        </label>

        <input
          type="number"
          min="0.00000001"
          max="1000000"
          step="0.00000001"
          required
          value={usdtPrice}
          onChange={(event) => setUsdtPrice(event.target.value)}
          className={`${inputClass} mt-2 max-w-md text-xl font-bold`}
        />

        <label className="mt-5 flex items-center gap-3">
          <input
            type="checkbox"
            checked={usdtEnabled}
            onChange={(event) => setUsdtEnabled(event.target.checked)}
            className="h-5 w-5 accent-blue-600"
          />
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Enable USDT membership payments
          </span>
        </label>
      </section>

      {/* PAYMENT DESTINATIONS */}

      <section className="space-y-5">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Payment Destinations
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Add and manage multiple payment destinations. Members
            will only see enabled destinations.
          </p>
        </div>

        {SECTIONS.map((section) => (
          <section key={section.key} className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {section.title}
                </h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {section.description}
                </p>
              </div>

              <button
                type="button"
                onClick={() => addDestination(section.key)}
                className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
              >
                + Add Destination
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {destinations[section.key].length === 0 && (
                <p className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-sm text-slate-500 dark:text-slate-400">
                  No destinations added yet.
                </p>
              )}

              {destinations[section.key].map((item, index) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="font-bold text-slate-800 dark:text-slate-100">
                      Destination {index + 1}
                    </h4>

                    <button
                      type="button"
                      onClick={() =>
                        deleteDestination(section.key, item.id)
                      }
                      className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
                    >
                      Delete
                    </button>
                  </div>

                  <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Destination Label
                  </label>

                  <input
                    value={item.label}
                    onChange={(event) =>
                      updateDestination(section.key, item.id, {
                        label: event.target.value,
                      })
                    }
                    placeholder="Example: Main Payment QR"
                    maxLength={80}
                    required
                    className={`${inputClass} mt-2`}
                  />

                  {section.key === "qr" && (
                    <div className="mt-4">
                      <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        QR Image
                      </label>

                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(event) =>
                          uploadQr(event, item.id)
                        }
                        className="mt-2 block w-full text-sm text-slate-700 dark:text-slate-200"
                      />

                      {uploadingId === item.id && (
                        <p className="mt-2 text-sm text-blue-600 dark:text-blue-400">
                          Uploading QR image...
                        </p>
                      )}

                      {item.imageUrl && (
                        <div className="mt-4">
                          <img
                            src={item.imageUrl}
                            alt={item.label || "Payment QR"}
                            className="h-48 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 object-contain p-2"
                          />
                          <p className="mt-2 text-xs text-green-700 dark:text-green-400">
                            QR image uploaded.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {section.key === "upi" && (
                    <>
                      <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        UPI ID
                      </label>

                      <input
                        value={item.upiId ?? ""}
                        onChange={(event) =>
                          updateDestination(section.key, item.id, {
                            upiId: event.target.value,
                          })
                        }
                        placeholder="example@bank"
                        required
                        className={`${inputClass} mt-2`}
                      />

                      <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Payee Name
                      </label>

                      <input
                        value={item.payeeName ?? ""}
                        onChange={(event) =>
                          updateDestination(section.key, item.id, {
                            payeeName: event.target.value,
                          })
                        }
                        placeholder="Registered Payee Name"
                        maxLength={100}
                        required
                        className={`${inputClass} mt-2`}
                      />
                    </>
                  )}

                  {(section.key === "bep20" ||
                    section.key === "polygon") && (
                    <>
                      <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {section.key === "bep20"
                          ? "BEP20 Wallet Address"
                          : "Polygon Wallet Address"}
                      </label>

                      <input
                        value={item.address ?? ""}
                        onChange={(event) =>
                          updateDestination(section.key, item.id, {
                            address: event.target.value.trim(),
                          })
                        }
                        placeholder="0x..."
                        maxLength={42}
                        required
                        className={`${inputClass} mt-2 font-mono`}
                      />
                    </>
                  )}

                  <label className="mt-5 flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={item.enabled}
                      onChange={(event) =>
                        updateDestination(section.key, item.id, {
                          enabled: event.target.checked,
                        })
                      }
                      className="h-5 w-5 accent-blue-600"
                    />

                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Enable this destination
                    </span>
                  </label>
                </div>
              ))}
            </div>
          </section>
        ))}
      </section>

      {/* SAVE */}

      <section className={cardClass}>
        <button
          type="submit"
          disabled={saving || Boolean(uploadingId) || !price || Number(price) <= 0 || !usdtPrice || Number(usdtPrice) <= 0}
          className="w-full rounded-xl bg-blue-600 px-6 py-4 font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {saving ? "Saving Settings..." : "Save All Payment Settings"}
        </button>

        {message && (
          <p
            role="status"
            className="mt-4 rounded-xl bg-slate-100 dark:bg-slate-800 p-4 text-sm text-slate-700 dark:text-slate-200"
          >
            {message}
          </p>
        )}
      </section>
    </form>
  );
}
