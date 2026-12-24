/**
 * Bengali transactional email templates. Data is escaped; links must be absolute URLs built by
 * the caller from configuration (never from request headers).
 */
export interface MailTemplates {
  "verify-email": { fullName: string; verifyUrl: string; expiresInHours: number };
  "password-reset": { fullName: string; resetUrl: string; expiresInMinutes: number };
  "password-changed": { fullName: string };
  "order-confirmation": {
    fullName: string;
    orderNumber: string;
    /** Taka, already rounded to 2 decimals. */
    total: number;
    items: Array<{ name: string; quantity: number; lineTotal: number }>;
    paymentMethod: string;
    trackUrl?: string;
  };
  "newsletter-confirm": { confirmUrl: string };
  /** A14 (#16): a product the customer asked about is back in stock. price in Taka (current effective price). */
  "back-in-stock": { productName: string; variantLabel: string | null; price: number; productUrl: string };
  /** A05 (#17): customer cancelled an order. refund.amount in Taka; manual = staff will arrange the refund. */
  "order-cancelled": {
    fullName: string;
    orderNumber: string;
    reason: string;
    refund: { amount: number; manual: boolean } | null;
    trackUrl?: string;
  };
}
export type MailTemplateName = keyof MailTemplates;

export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

const BRAND = "ক্রয়বেলা";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? url : "#";
}

const bnDigits = (s: string | number) => String(s).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
export function formatTaka(amount: number): string {
  const [int, frac] = amount.toFixed(2).split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `৳${bnDigits(frac === "00" ? grouped : `${grouped}.${frac}`)}`;
}

function layout(title: string, bodyHtml: string): string {
  return (
    `<!doctype html><html lang="bn"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>` +
    `<body style="font-family:'Anek Bangla','Hind Siliguri',Arial,sans-serif;background:#f6f6f6;padding:24px;color:#1f2937">` +
    `<div style="max-width:560px;margin:0 auto;background:#fff;border-radius:8px;padding:24px">` +
    `<h1 style="font-size:20px;margin:0 0 16px">${BRAND}</h1>${bodyHtml}` +
    `<p style="font-size:12px;color:#6b7280;margin-top:24px">এই ইমেইলটি স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে। অনুগ্রহ করে উত্তর দেবেন না।</p>` +
    `</div></body></html>`
  );
}

function button(url: string, label: string): string {
  return (
    `<p><a href="${escapeHtml(safeUrl(url))}" style="display:inline-block;background:#0f766e;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>` +
    `<p style="font-size:12px;color:#6b7280;word-break:break-all">বাটন কাজ না করলে এই লিংকটি ব্রাউজারে খুলুন: ${escapeHtml(safeUrl(url))}</p>`
  );
}

type Renderer<K extends MailTemplateName> = (d: MailTemplates[K]) => RenderedMail;

const renderers: { [K in MailTemplateName]: Renderer<K> } = {
  "verify-email": (d) => {
    const subject = `${BRAND}: আপনার ইমেইল ঠিকানা যাচাই করুন`;
    return {
      subject,
      html: layout(
        subject,
        `<p>প্রিয় ${escapeHtml(d.fullName)},</p><p>${BRAND}-এ অ্যাকাউন্ট খোলার জন্য ধন্যবাদ। নিচের বাটনে ক্লিক করে আপনার ইমেইল ঠিকানা যাচাই করুন। লিংকটি ${bnDigits(d.expiresInHours)} ঘণ্টা পর্যন্ত কার্যকর থাকবে।</p>${button(d.verifyUrl, "ইমেইল যাচাই করুন")}<p>আপনি এই অ্যাকাউন্ট না খুলে থাকলে ইমেইলটি উপেক্ষা করুন।</p>`,
      ),
      text: `প্রিয় ${d.fullName},\n\nআপনার ইমেইল ঠিকানা যাচাই করতে এই লিংকটি খুলুন (${bnDigits(d.expiresInHours)} ঘণ্টা কার্যকর):\n${safeUrl(d.verifyUrl)}\n\nআপনি এই অ্যাকাউন্ট না খুলে থাকলে ইমেইলটি উপেক্ষা করুন।`,
    };
  },
  "password-reset": (d) => {
    const subject = `${BRAND}: পাসওয়ার্ড রিসেট করুন`;
    return {
      subject,
      html: layout(
        subject,
        `<p>প্রিয় ${escapeHtml(d.fullName)},</p><p>আপনার অ্যাকাউন্টের পাসওয়ার্ড রিসেটের অনুরোধ পাওয়া গেছে। নিচের বাটনে ক্লিক করে নতুন পাসওয়ার্ড দিন। লিংকটি ${bnDigits(d.expiresInMinutes)} মিনিট কার্যকর থাকবে এবং একবারই ব্যবহার করা যাবে।</p>${button(d.resetUrl, "পাসওয়ার্ড রিসেট করুন")}<p>আপনি অনুরোধ না করে থাকলে এই ইমেইলটি উপেক্ষা করুন; আপনার পাসওয়ার্ড অপরিবর্তিত থাকবে।</p>`,
      ),
      text: `প্রিয় ${d.fullName},\n\nপাসওয়ার্ড রিসেট করতে এই লিংকটি খুলুন (${bnDigits(d.expiresInMinutes)} মিনিট কার্যকর, একবার ব্যবহারযোগ্য):\n${safeUrl(d.resetUrl)}\n\nআপনি অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।`,
    };
  },
  "password-changed": (d) => {
    const subject = `${BRAND}: আপনার পাসওয়ার্ড পরিবর্তন করা হয়েছে`;
    return {
      subject,
      html: layout(
        subject,
        `<p>প্রিয় ${escapeHtml(d.fullName)},</p><p>আপনার অ্যাকাউন্টের পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে এবং অন্যান্য ডিভাইস থেকে সাইন আউট করা হয়েছে।</p><p>আপনি এই পরিবর্তন না করে থাকলে এখনই "পাসওয়ার্ড ভুলে গেছেন" ব্যবহার করে পাসওয়ার্ড রিসেট করুন।</p>`,
      ),
      text: `প্রিয় ${d.fullName},\n\nআপনার পাসওয়ার্ড পরিবর্তন করা হয়েছে। আপনি এটি না করে থাকলে এখনই পাসওয়ার্ড রিসেট করুন।`,
    };
  },
  "order-confirmation": (d) => {
    const subject = `${BRAND}: অর্ডার ${d.orderNumber} গ্রহণ করা হয়েছে`;
    const rows = d.items
      .map(
        (i) =>
          `<tr><td style="padding:4px 0">${escapeHtml(i.name)} × ${bnDigits(i.quantity)}</td><td style="text-align:right">${formatTaka(i.lineTotal)}</td></tr>`,
      )
      .join("");
    return {
      subject,
      html: layout(
        subject,
        `<p>প্রিয় ${escapeHtml(d.fullName)},</p><p>আপনার অর্ডার <strong>${escapeHtml(d.orderNumber)}</strong> আমরা পেয়েছি।</p><table style="width:100%;border-collapse:collapse">${rows}<tr><td style="padding-top:8px;border-top:1px solid #e5e7eb"><strong>সর্বমোট</strong></td><td style="text-align:right;padding-top:8px;border-top:1px solid #e5e7eb"><strong>${formatTaka(d.total)}</strong></td></tr></table><p>পেমেন্ট পদ্ধতি: ${escapeHtml(d.paymentMethod)}</p>${d.trackUrl ? button(d.trackUrl, "অর্ডার ট্র্যাক করুন") : ""}`,
      ),
      text: `প্রিয় ${d.fullName},\n\nআপনার অর্ডার ${d.orderNumber} আমরা পেয়েছি।\n${d.items.map((i) => `- ${i.name} × ${i.quantity}: ${formatTaka(i.lineTotal)}`).join("\n")}\nসর্বমোট: ${formatTaka(d.total)}\nপেমেন্ট পদ্ধতি: ${d.paymentMethod}${d.trackUrl ? `\nট্র্যাক করুন: ${safeUrl(d.trackUrl)}` : ""}`,
    };
  },
  "order-cancelled": (d) => {
    const subject = `${BRAND}: অর্ডার ${d.orderNumber} বাতিল করা হয়েছে`;
    const refundLine = d.refund
      ? d.refund.manual
        ? `আপনার পরিশোধিত ${formatTaka(d.refund.amount)} ফেরত দেওয়ার ব্যবস্থা আমাদের টিম করবে এবং প্রয়োজনে আপনার সাথে যোগাযোগ করবে।`
        : `আপনার পরিশোধিত ${formatTaka(d.refund.amount)} ফেরতের প্রক্রিয়া শুরু হয়েছে। ব্যাংক বা মোবাইল ব্যাংকিং অনুযায়ী টাকা পৌঁছাতে কয়েক কার্যদিবস লাগতে পারে।`
      : "";
    return {
      subject,
      html: layout(
        subject,
        `<p>প্রিয় ${escapeHtml(d.fullName)},</p><p>আপনার অনুরোধে অর্ডার <strong>${escapeHtml(d.orderNumber)}</strong> বাতিল করা হয়েছে।</p><p>কারণ: ${escapeHtml(d.reason)}</p>${refundLine ? `<p>${escapeHtml(refundLine)}</p>` : ""}<p>আপনি এই অনুরোধ না করে থাকলে দ্রুত আমাদের সাথে যোগাযোগ করুন।</p>${d.trackUrl ? button(d.trackUrl, "অর্ডারের অবস্থা দেখুন") : ""}`,
      ),
      text: `প্রিয় ${d.fullName},\n\nআপনার অনুরোধে অর্ডার ${d.orderNumber} বাতিল করা হয়েছে।\nকারণ: ${d.reason}${refundLine ? `\n${refundLine}` : ""}\nআপনি এই অনুরোধ না করে থাকলে দ্রুত আমাদের সাথে যোগাযোগ করুন।${d.trackUrl ? `\nঅবস্থা দেখুন: ${safeUrl(d.trackUrl)}` : ""}`,
    };
  },
  "newsletter-confirm": (d) => {
    const subject = `${BRAND}: নিউজলেটার সাবস্ক্রিপশন নিশ্চিত করুন`;
    return {
      subject,
      html: layout(
        subject,
        `<p>${BRAND}-এর নিউজলেটারে সাবস্ক্রাইব করার অনুরোধ পাওয়া গেছে। নিশ্চিত করতে নিচের বাটনে ক্লিক করুন।</p>${button(d.confirmUrl, "সাবস্ক্রিপশন নিশ্চিত করুন")}<p>আপনি অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন; কোনো ইমেইল পাঠানো হবে না।</p>`,
      ),
      text: `নিউজলেটার সাবস্ক্রিপশন নিশ্চিত করতে এই লিংকটি খুলুন:\n${safeUrl(d.confirmUrl)}\n\nআপনি অনুরোধ না করে থাকলে ইমেইলটি উপেক্ষা করুন।`,
    };
  },
  "back-in-stock": (d) => {
    const subject = `${BRAND}: "${d.productName}" আবার স্টকে এসেছে`;
    const item = d.variantLabel ? `${d.productName} (${d.variantLabel})` : d.productName;
    return {
      subject,
      html: layout(
        subject,
        `<p>সুখবর! আপনি যে পণ্যটির জন্য অপেক্ষা করছিলেন, <strong>${escapeHtml(item)}</strong>, আবার স্টকে এসেছে। এখনকার দাম ${formatTaka(d.price)}।</p><p>স্টক সীমিত, তাই দেরি না করে অর্ডার করুন।</p>${button(d.productUrl, "পণ্যটি দেখুন")}<p>আপনি এই পণ্যের জন্য "স্টকে এলে জানান" চালু করেছিলেন বলে এই ইমেইলটি একবারই পাঠানো হলো।</p>`,
      ),
      text: `সুখবর! ${item} আবার স্টকে এসেছে। এখনকার দাম ${formatTaka(d.price)}।\nপণ্যটি দেখুন: ${safeUrl(d.productUrl)}\n\nআপনি "স্টকে এলে জানান" চালু করেছিলেন বলে এই ইমেইলটি একবারই পাঠানো হলো।`,
    };
  },
};

export function isMailTemplate(name: string): name is MailTemplateName {
  return Object.prototype.hasOwnProperty.call(renderers, name);
}

export function renderMail<K extends MailTemplateName>(template: K, data: MailTemplates[K]): RenderedMail {
  return (renderers[template] as Renderer<K>)(data);
}
