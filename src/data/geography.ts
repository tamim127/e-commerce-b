/** Bangladesh administrative areas used by the address forms (subset for the mock). */
export interface District {
  name: string;
  upazilas: string[];
}

export interface Division {
  name: string;
  districts: District[];
}

export const DIVISIONS: Division[] = [
  { name: "ঢাকা", districts: [
    { name: "ঢাকা", upazilas: ["ধানমন্ডি", "মিরপুর", "উত্তরা", "মোহাম্মদপুর", "গুলশান"] },
    { name: "গাজীপুর", upazilas: ["গাজীপুর সদর", "কালিয়াকৈর", "কাপাসিয়া"] },
  ] },
  { name: "চট্টগ্রাম", districts: [
    { name: "চট্টগ্রাম", upazilas: ["পাঁচলাইশ", "কোতোয়ালি", "হালিশহর", "খুলশী"] },
    { name: "কক্সবাজার", upazilas: ["কক্সবাজার সদর", "টেকনাফ", "উখিয়া"] },
  ] },
  { name: "রাজশাহী", districts: [
    { name: "রাজশাহী", upazilas: ["বোয়ালিয়া", "মোহনপুর", "পবা"] },
    { name: "নাটোর", upazilas: ["নাটোর সদর", "লালপুর"] },
  ] },
  { name: "খুলনা", districts: [
    { name: "খুলনা", upazilas: ["সোনাডাঙ্গা", "খালিশপুর", "দাকোপ"] },
    { name: "যশোর", upazilas: ["যশোর সদর", "কেশবপুর"] },
  ] },
  { name: "বরিশাল", districts: [
    { name: "বরিশাল", upazilas: ["কোতোয়ালি", "বাকেরগঞ্জ"] },
    { name: "পটুয়াখালী", upazilas: ["পটুয়াখালী সদর", "কলাপাড়া"] },
  ] },
  { name: "সিলেট", districts: [
    { name: "সিলেট", upazilas: ["সিলেট সদর", "জকিগঞ্জ", "বালাগঞ্জ"] },
    { name: "মৌলভীবাজার", upazilas: ["মৌলভীবাজার সদর", "শ্রীমঙ্গল"] },
  ] },
  { name: "রংপুর", districts: [
    { name: "রংপুর", upazilas: ["রংপুর সদর", "পীরগঞ্জ"] },
    { name: "দিনাজপুর", upazilas: ["দিনাজপুর সদর", "বিরল"] },
  ] },
  { name: "ময়মনসিংহ", districts: [
    { name: "ময়মনসিংহ", upazilas: ["ময়মনসিংহ সদর", "ফুলবাড়িয়া"] },
    { name: "জামালপুর", upazilas: ["জামালপুর সদর", "মেলান্দহ"] },
  ] },
];

export function districtsOf(division: string): District[] {
  return DIVISIONS.find((d) => d.name === division)?.districts ?? [];
}

export function upazilasOf(division: string, district: string): string[] {
  return districtsOf(division).find((d) => d.name === district)?.upazilas ?? [];
}
