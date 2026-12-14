import type { Metadata } from "next";
import Link from "next/link";
import { BulletList, LegalPage, LegalSection, UPDATED_DATE } from "@/components/static/legal-page";

export const metadata: Metadata = {
  title: "রিটার্ন ও রিফান্ড পলিসি",
  description: "কোন পণ্য কত দিনের মধ্যে ফেরত দেওয়া যাবে এবং রিফান্ড কীভাবে পাবেন।",
};

export default function ReturnPolicyPage() {
  return (
    <LegalPage title="রিটার্ন ও রিফান্ড পলিসি" updated={UPDATED_DATE} intro="পণ্য হাতে পাওয়ার ৭ দিনের মধ্যে নির্দিষ্ট শর্তে ফেরত দেওয়া যায়।">
      <LegalSection id="window" title="১. ফেরতের সময়সীমা">
        <p>পণ্য হাতে পাওয়ার তারিখ থেকে ৭ দিনের মধ্যে রিটার্ন অনুরোধ করতে হবে। ডেলিভারির আগে বাতিল করলে সম্পূর্ণ অর্থ ফেরত দেওয়া হবে।</p>
      </LegalSection>
      <LegalSection id="eligible" title="২. যেসব পণ্য ফেরতযোগ্য">
        <BulletList items={["ভুল, ক্ষতিগ্রস্ত বা ত্রুটিপূর্ণ পণ্য", "ছবির সাথে না মেলা পণ্য", "ভুল সাইজ বা রঙের পণ্য (অপশন বদলের সুযোগ সাপেক্ষে)"]} />
      </LegalSection>
      <LegalSection id="not-eligible" title="৩. যেসব পণ্য ফেরতযোগ্য নয়">
        <BulletList items={["ব্যবহৃত, ধোয়া বা নষ্ট হয়েছে এমন পণ্য", "মূল প্যাকেট, ট্যাগ বা সিল খোলা পণ্য (স্বাস্থ্য ও হাইজিন সংক্রান্ত পণ্য যেমন প্রসাধনী, অন্তর্বাস)", "খাদ্যপণ্য ও ব্যক্তিগত যত্নের খোলা পণ্য"]} />
      </LegalSection>
      <LegalSection id="process" title="৪. রিটার্নের প্রক্রিয়া">
        <BulletList items={["অ্যাকাউন্ট থেকে অর্ডার বেছে নিয়ে রিটার্নের অনুরোধ দিন বা গ্রাহক সহায়তায় যোগাযোগ করুন।", "আমাদের প্রতিনিধি পণ্য সংগ্রহ করবে। সংগ্রহের সময় পণ্যটি যাচাই করা হবে।", "যাচাই সফল হলে রিফান্ড প্রক্রিয়া শুরু হবে।"]} />
      </LegalSection>
      <LegalSection id="refund" title="৫. রিফান্ড">
        <p>ক্যাশ অন ডেলিভারির ক্ষেত্রে bKash বা Nagad নম্বরে, অথবা ব্যাংক/কার্টে ফেরত দেওয়া হবে। সাধারণত ৫–৭ কার্যদিবসের মধ্যে অর্থ পাঠানো হয়। বিকাশ, নগদ বা কার্ডের নিজস্ব প্রক্রিয়ায় আরও সময় লাগতে পারে।</p>
      </LegalSection>
      <LegalSection id="contact" title="৬. সহায়তা">
        <p>রিটার্ন নিয়ে প্রশ্ন থাকলে <Link href="/contact" className="font-semibold text-brand-700 hover:underline">যোগাযোগ পাতা</Link> থেকে বার্তা পাঠান।</p>
      </LegalSection>
    </LegalPage>
  );
}
