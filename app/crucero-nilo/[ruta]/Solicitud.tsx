"use client";

import { useRef, useState, type FormEvent } from "react";
import { InquiryVerification } from "@/components/pages/InquiryVerification";
import { readAttribution } from "@/lib/ad-attribution";
import { trackGaEvent } from "@/lib/ga-browser";
import { newMetaEventId, trackMetaEvent } from "@/lib/meta-pixel";
import { trackOpenAiLead } from "@/lib/openai-pixel";
import type { InquiryPayload } from "@/lib/inquiry-email";
import s from "./viaje.module.css";

type Props = {
  voyage: string;
  name: string;
  nights: number;
  options: { day: string; label: string }[];
};

export function Solicitud({ voyage, name, nights, options }: Props) {
  const [token, setToken] = useState("");
  const [version, reset] = useState(0);
  const [state, setState] = useState<"ready" | "sending" | "sent">("ready");
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (!token) {
      setError("Completa la verificación de seguridad antes de enviar la consulta.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    if (value("website")) return;
    const departure = options.find(d => d.day === value("departure"));
    const guests = Number(value("guests"));
    if (!Number.isInteger(guests) || guests < 1 || guests > 20 || value("name").length < 2) {
      setError("Revisa tu nombre y el número de viajeros.");
      return;
    }
    const enquiry: InquiryPayload = {
      type: "contact", name: value("name"), email: value("email"),
      checkIn: departure?.day, website: "", selection: { voyageSlug: voyage },
      message: [
        "Consulta en español · " + name + " · " + nights + " noches",
        "Salida solicitada · " + (departure?.day ?? "Fechas flexibles en 2027"),
        "Viajeros · " + guests,
        value("message"),
      ].join("\n").trim(),
    };
    busy.current = true;
    setError("");
    setState("sending");
    let metaEventId = "";
    try {
      metaEventId = newMetaEventId();
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enquiry, turnstileToken: token, metaEventId, attribution: readAttribution() ?? undefined }),
      });
      if (!response.ok || (await response.json())?.ok !== true) throw new Error();
    } catch {
      busy.current = false;
      setState("ready");
      setError("No pudimos confirmar el envío. Revisa tus datos e inténtalo de nuevo o escríbenos por WhatsApp.");
      setToken("");
      reset(previous => previous + 1);
      return;
    }
    setState("sent");
    // Match the existing contact flow. These are enquiries only, never payments.
    trackGaEvent("generate_lead", { lead_type: "contact" });
    trackGaEvent("contact_form_success", { lead_type: "contact" });
    trackMetaEvent("Lead", { content_name: "contact" }, metaEventId);
    trackOpenAiLead(metaEventId);
  }

  if (state === "sent") return (
    <div role="status" className={s.result}>
      <strong>Gracias por tu consulta.</strong>
      <p>Te responderemos por correo electrónico en español. La reserva aún no está confirmada.</p>
    </div>
  );

  return (
    <form onSubmit={send} className={s.form}>
      <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <label>Fecha de salida
        <select name="departure">
          <option value="">Fechas flexibles en 2027</option>
          {options.map(d => <option value={d.day} key={d.day}>{d.label}</option>)}
        </select>
      </label>
      {options.length === 0 && <p>Indica tus fechas preferidas en el mensaje para que podamos consultarlas.</p>}
      <div className={s.pair}>
        <label>Nombre y apellidos
          <input name="name" autoComplete="name" required minLength={2} maxLength={120} />
        </label>
        <label>Viajeros
          <select name="guests" defaultValue="2">
            {Array.from({ length: 20 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
      </div>
      <label>Correo electrónico
        <input type="email" name="email" autoComplete="email" required maxLength={254} />
      </label>
      <label>Mensaje (opcional)
        <textarea name="message" rows={2} maxLength={2000} placeholder="Fechas alternativas, tipo de camarote o preguntas…" />
      </label>
      <InquiryVerification type="contact" onToken={setToken} resetVersion={version} appearance="interaction-only" />
      {error && <p className={s.error} role="alert">{error}</p>}
      <button type="submit" disabled={state === "sending"}>{state === "sending" ? "Enviando…" : "Solicitar disponibilidad"}</button>
    </form>
  );
}
