import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSailingAvailability } from "@/lib/availability-service";
import { PUBLIC_CONTACT } from "@/lib/public-contact";
import { Solicitud } from "./Solicitud";
import s from "./viaje.module.css";

const routes = {
  "asuan-luxor": {
    name: "De Asuán a Lúxor", duration: "3-nights-aswan-luxor", nights: 3,
    departure: "miércoles", arrival: "sábado", other: "luxor-asuan",
  },
  "luxor-asuan": {
    name: "De Lúxor a Asuán", duration: "4-nights-luxor-aswan", nights: 4,
    departure: "sábado", arrival: "miércoles", other: "asuan-luxor",
  },
} as const;

type Props = { params: Promise<{ ruta: string }> };
function routeFor(ruta: string) {
  if (ruta !== "asuan-luxor" && ruta !== "luxor-asuan") notFound();
  return routes[ruta];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = routeFor((await params).ruta);
  return {
    title: route.name + " en dahabiya · " + route.nights + " noches en el Nilo",
    description: "Salidas y precios de Hathor en 2027. Consulta disponibilidad en español directamente con nuestro equipo de reservas.",
    robots: { index: false, follow: true },
  };
}

// Generate only on a real request. Cache the two public itineraries, never guest data.
export const revalidate = 300;
export function generateStaticParams() { return []; }

const usd = new Intl.NumberFormat("es-ES", {
  style: "currency", currency: "USD", currencyDisplay: "code", maximumFractionDigits: 0,
});
const calendar = new Intl.DateTimeFormat("es-ES", {
  timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
});

async function departures(route: ReturnType<typeof routeFor>) {
  const sailings = await getSailingAvailability({
    duration: route.duration, from: "2027-01-01", to: "2028-01-01", adults: 2, rooms: 1,
  });
  return sailings.flatMap(sailing => {
    if (sailing.soldOut || sailing.duration !== route.duration || sailing.nights !== route.nights) return [];
    const cents = Math.min(...sailing.types.filter(t =>
      t.status === "AVAILABLE" && t.availableCabins > 0 && t.priceCents > 0
    ).map(t => t.priceCents));
    if (!Number.isSafeInteger(cents)) return [];
    const day = sailing.departureTime.slice(0, 10);
    return [{ day, cents, label: calendar.format(new Date(sailing.departureTime)) + " · desde " + usd.format(cents / 100) }];
  });
}

export default async function Crucero({ params }: Props) {
  const route = routeFor((await params).ruta);
  const other = routes[route.other];
  const options = await departures(route).catch(() => {
    console.warn("[crucero-nilo] Calendar temporarily unavailable");
    return [];
  });
  const price = options.length ? usd.format(Math.min(...options.map(d => d.cents)) / 100) : null;
  const question = "Hola, quisiera consultar disponibilidad para 2027. " + route.name + ", " + route.nights + " noches.";
  return (
    <main lang="es" className={s.page}>
      <header className={s.top}>
        <Link href="/" prefetch={false} aria-label="Hathor · Inicio" className={s.brand}>HATHOR</Link>
        <a href={PUBLIC_CONTACT.whatsappUrl + "&text=" + encodeURIComponent(question)} target="_blank" rel="noopener noreferrer">WhatsApp en español ↗</a>
      </header>
      <div className={s.grid}>
        <article className={s.story}>
          <p className={s.kicker}>Dahabiya Hathor · Egipto 2027</p>
          <h1>{route.name}</h1>
          <p className={s.schedule}>{route.nights} noches por el Nilo · De {route.departure} a {route.arrival}</p>
          <figure className={s.image}>
            <Image src="/media/hathor/scraped/cabin-1.webp" alt="Camarote de la dahabiya Hathor con vistas al Nilo" fill unoptimized preload />
          </figure>
          <div className={s.fare}>
            <p>{price ? <>Desde <strong>{price}</strong></> : "Tarifas bajo consulta"}</p>
            <span>Por camarote para hasta dos personas · {route.nights} noches</span>
          </div>
          <p className={s.detail}>Despierta frente al Nilo en un camarote de 22 m² con ventanales panorámicos y aire acondicionado. El precio varía según la fecha y la categoría del camarote.</p>
          <a href="#consulta" className={s.jump}>Consultar fechas en español ↓</a>
        </article>
        <section className={s.panel} id="consulta" aria-labelledby="form-title">
          <h2 id="form-title">Consulta tu viaje</h2>
          <p>Te responderemos en español con la disponibilidad y el precio para tu grupo. Sin compromiso ni pago.</p>
          <Solicitud key={route.duration} voyage={route.duration} name={route.name} nights={route.nights} options={options} />
          <a className={s.checkout} href={"/booking?duration=" + route.duration}>Reservar directamente en inglés ↗</a>
        </section>
      </div>
      <footer className={s.bottom}>
        <Link href={"/crucero-nilo/" + route.other} prefetch={false}>{other.name} · {other.nights} noches →</Link>
        <a href={"mailto:" + PUBLIC_CONTACT.email}>{PUBLIC_CONTACT.email}</a>
      </footer>
    </main>
  );
}
