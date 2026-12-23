import { ProductImage } from "@/components/shared/product-image";
import Link from "next/link";
import { Camera, Mail, MapPin, Phone, Play } from "lucide-react";
import { SITE_CONFIG } from "@/config/site";
import { TOP_CATEGORIES } from "@/data/categories";
import { toBengaliDigits } from "@/lib/format";
import { Logo } from "./logo";

const HELP_LINKS = [
  { label: "আমাদের সম্পর্কে", href: "/about" },
  { label: "যোগাযোগ", href: "/contact" },
  { label: "অর্ডার ট্র্যাক করুন", href: "/track-order" },
  { label: "রিটার্ন ও রিফান্ড", href: "/return-policy" },
  { label: "প্রাইভেসি পলিসি", href: "/privacy-policy" },
  { label: "শর্তাবলি", href: "/terms" },
];

/** Lucide has no brand marks, so social links use neutral glyphs with accessible labels. */
function FacebookGlyph({ className }: { className?: string }) {
  return (
    <span className={`${className ?? ""} flex items-center justify-center text-sm leading-none font-extrabold`} aria-hidden>
      f
    </span>
  );
}

const ALL_SOCIALS = [
  { label: "Facebook", href: SITE_CONFIG.socials.facebook, icon: FacebookGlyph },
  { label: "Instagram", href: SITE_CONFIG.socials.instagram, icon: Camera },
  { label: "YouTube", href: SITE_CONFIG.socials.youtube, icon: Play },
];

const SOCIALS = ALL_SOCIALS.filter((s) => Boolean(s.href));

const PAYMENTS = ["ক্যাশ অন ডেলিভারি", "bKash", "Nagad", "কার্ড"];

const linkClass = "inline-block py-1 text-ink-300 transition hover:text-white";

/** Footer over a background image (public/brand/footer-bg.jpg). The link columns sit on a frosted panel so text stays legible. */
export function SiteFooter() {
  return (
    <footer className="relative isolate mt-20 overflow-hidden pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-ink-300 md:pb-0">
      <ProductImage src="/brand/footer-bg.jpg" alt="" fallback={null} fill sizes="100vw" quality={75} className="-z-20 object-cover object-center" />
      <div className="absolute inset-0 -z-10 bg-black/20" aria-hidden />

      <div className="container-page pt-16 pb-6">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.3fr_1fr_1fr_1.2fr] lg:gap-x-10">
          <div className="col-span-2 space-y-5 lg:col-span-1">
            <Logo inverted />
            <p className="max-w-xs text-sm leading-relaxed">{SITE_CONFIG.description}</p>
            <div className="flex gap-2">
              {SOCIALS.map(({ label, href, icon: Icon }) => (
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
          </div>

          <div className="hidden lg:block">
            <h2 className="mb-4 text-sm font-semibold text-white">ক্যাটাগরি</h2>
            <ul className="space-y-2.5 text-sm">
              {TOP_CATEGORIES.map((category) => (
                <li key={category.id}>
                  <Link prefetch={false} href={`/category/${category.slug}`} className={linkClass}>
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <h2 className="mb-4 text-sm font-semibold text-white">সহায়তা</h2>
            <ul className="space-y-2.5 text-sm">
              {HELP_LINKS.map((link) => (
                <li key={link.href}>
                  <Link prefetch={false} href={link.href} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1">
            <h2 className="mb-4 text-sm font-semibold text-white">যোগাযোগ</h2>
            <ul className="space-y-3 text-sm">
              {SITE_CONFIG.supportPhone ? <li className="flex gap-2.5"><Phone className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /><a href={`tel:${SITE_CONFIG.supportPhone.replace(/[^+\d]/g, "")}`} className="hover:text-white">{SITE_CONFIG.supportPhone}</a></li> : null}
              {SITE_CONFIG.supportEmail ? <li className="flex gap-2.5"><Mail className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden /><a href={`mailto:${SITE_CONFIG.supportEmail}`} className="hover:text-white">{SITE_CONFIG.supportEmail}</a></li> : null}
              {SITE_CONFIG.address ? <li className="flex gap-2.5"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-300" aria-hidden />{SITE_CONFIG.address}</li> : null}
            </ul>
            <p className="mt-6 mb-2 text-xs font-semibold text-ink-300">পেমেন্ট পদ্ধতি</p>
            <ul className="flex flex-wrap gap-1.5">
              {PAYMENTS.map((payment) => (
                <li key={payment} className="rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white">{payment}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-2 border-t border-white/15 pt-6 text-xs text-ink-300 sm:flex-row sm:items-center sm:justify-between">
          <p>© {toBengaliDigits(SITE_CONFIG.copyrightYear)} {SITE_CONFIG.name}। সর্বস্বত্ব সংরক্ষিত।</p>
          <p>ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)</p>
        </div>
      </div>
    </footer>
  );
}
