import { Suspense } from "react";
import { Camera, Mail, MapPin, Phone, Play } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { getSiteInfo, type SiteContent } from "@/services/content.service";

/*
 * Footer business information (socials + contact list) from getSiteInfo(): production reads `GET /content/site`
 * (admin settings, cached with tag `content`), demo uses SITE_CONFIG. Each part streams inside its own Suspense
 * boundary whose fallback renders the configured values with the same markup, so the footer never waits on the API
 * and a build without a reachable API still prerenders. Markup and classes are A07's approved footer design.
 */

type Socials = SiteContent["socials"];
type Contact = Pick<SiteContent, "supportPhone" | "supportEmail" | "address">;

/** Lucide has no brand marks, so social links use neutral glyphs with accessible labels. */
function FacebookGlyph({ className }: { className?: string }) {
  return (
    <span className={`${className ?? ""} flex items-center justify-center text-sm leading-none font-extrabold`} aria-hidden>
      f
    </span>
  );
}

function SocialLinks({ socials }: { socials: Socials }) {
  const items = [
    { label: "Facebook", href: socials.facebook, icon: FacebookGlyph },
    { label: "Instagram", href: socials.instagram, icon: Camera },
    { label: "YouTube", href: socials.youtube, icon: Play },
  ].filter((s) => Boolean(s.href));
  return (
    <div className="flex gap-2">
      {items.map(({ label, href, icon: Icon }) => (
        <a
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${label} পেজ`}
          className="flex size-10 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:border-transparent hover:bg-brand-600"
        >
          <Icon className="size-4" aria-hidden />
        </a>
      ))}
    </div>
  );
}

function ContactList({ supportPhone, supportEmail, address }: Contact) {
  return (
    <ul className="space-y-3 text-sm">
      {supportPhone ? <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /><a href={`tel:${supportPhone.replace(/[^+\d]/g, "")}`} className="hover:text-white">{supportPhone}</a></li> : null}
      {supportEmail ? <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /><a href={`mailto:${supportEmail}`} className="hover:text-white">{supportEmail}</a></li> : null}
      {address ? <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden />{address}</li> : null}
    </ul>
  );
}

async function SocialLinksWithData() {
  return <SocialLinks socials={(await getSiteInfo()).socials} />;
}

async function ContactListWithData() {
  return <ContactList {...await getSiteInfo()} />;
}

export function FooterSocials() {
  return (
    <Suspense fallback={<SocialLinks socials={SITE_CONFIG.socials} />}>
      <SocialLinksWithData />
    </Suspense>
  );
}

export function FooterContactList() {
  return (
    <Suspense fallback={<ContactList supportPhone={SITE_CONFIG.supportPhone} supportEmail={SITE_CONFIG.supportEmail} address={SITE_CONFIG.address} />}>
      <ContactListWithData />
    </Suspense>
  );
}
