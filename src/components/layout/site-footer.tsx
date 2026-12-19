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

const SOCIALS = [
  { label: "Facebook", href: SITE_CONFIG.socials.facebook, icon: FacebookGlyph },
  { label: "Instagram", href: SITE_CONFIG.socials.instagram, icon: Camera },
  { label: "YouTube", href: SITE_CONFIG.socials.youtube, icon: Play },
];

const PAYMENTS = ["ক্যাশ অন ডেলিভারি", "bKash", "Nagad", "কার্ড"];

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-ink-900/88 text-ink-300 backdrop-blur-2xl">
      <div className="container-page grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <Logo inverted />
          <p className="max-w-xs text-sm leading-relaxed">{SITE_CONFIG.description}</p>
          <div className="flex gap-2">
            {SOCIALS.map(({ label, href, icon: Icon }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`${label} পেজ`} className="flex size-9 items-center justify-center rounded-full bg-ink-800 text-ink-200 transition hover:bg-brand-600 hover:text-white">
                <Icon className="size-4" aria-hidden />
              </a>
            ))}
          </div>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-white">ক্যাটাগরি</h3>
          <ul className="space-y-2 text-sm">
            {TOP_CATEGORIES.map((category) => (
              <li key={category.id}>
                <Link href={`/category/${category.slug}`} className="transition hover:text-brand-300">
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-white">সহায়তা</h3>
          <ul className="space-y-2 text-sm">
            {HELP_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="transition hover:text-brand-300">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="mb-4 text-sm font-semibold text-white">যোগাযোগ</h3>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />{SITE_CONFIG.supportPhone}</li>
            <li className="flex gap-2"><Mail className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />{SITE_CONFIG.supportEmail}</li>
            <li className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-brand-400" aria-hidden />{SITE_CONFIG.address}</li>
          </ul>
          <p className="mt-6 mb-2 text-xs font-semibold tracking-wide text-ink-400 uppercase">পেমেন্ট</p>
          <div className="flex flex-wrap gap-1.5">
            {PAYMENTS.map((p) => (
              <span key={p} className="rounded-md bg-ink-800 px-2 py-1 text-[11px] text-ink-200">{p}</span>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-ink-800">
        <div className="container-page flex flex-col gap-2 py-5 text-xs text-ink-400 sm:flex-row sm:justify-between">
          <p>© {toBengaliDigits(SITE_CONFIG.copyrightYear)} {SITE_CONFIG.name}। সর্বস্বত্ব সংরক্ষিত।</p>
          <p>ঢাকা, বাংলাদেশ · মূল্য টাকায় (৳)</p>
        </div>
      </div>
    </footer>
  );
}
