"use client";

import { useFormContext, useWatch } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { DIVISIONS, districtsOf, upazilasOf } from "@/data/geography";
import type { AddressFormValues } from "@/lib/checkout";
import { useLocale } from "@/lib/i18n/use-locale";
import { FormField, controlClass } from "./form-field";

/**
 * Name, phone, division → district → upazila cascade and address line.
 * Must be rendered inside a FormProvider whose values include the AddressFormValues keys.
 */
export function AddressFields() {
  const { pick } = useLocale();
  const { register, setValue, formState: { errors } } = useFormContext<AddressFormValues>();
  const division = useWatch<AddressFormValues, "division">({ name: "division" });
  const district = useWatch<AddressFormValues, "district">({ name: "district" });
  const districts = districtsOf(division);
  const upazilas = upazilasOf(division, district);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <FormField id="fullName" label={pick("পূর্ণ নাম", "Full name")} required error={errors.fullName?.message} className="sm:col-span-1">
        <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "fullName-error" : undefined} {...register("fullName")} />
      </FormField>
      <FormField id="phone" label={pick("মোবাইল নম্বর", "Mobile number")} required error={errors.phone?.message} hint={pick("যেমন 01712345678", "e.g. 01712345678")}>
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "phone-error" : undefined} {...register("phone")} />
      </FormField>

      <FormField id="division" label={pick("বিভাগ", "Division")} required error={errors.division?.message}>
        <select
          id="division"
          className={controlClass}
          aria-invalid={Boolean(errors.division)}
          {...register("division", {
            onChange: () => {
              setValue("district", "");
              setValue("upazila", "");
            },
          })}
        >
          <option value="">{pick("বিভাগ বেছে নিন", "Choose a division")}</option>
          {DIVISIONS.map((d) => (
            <option key={d.name} value={d.name}>{d.name}</option>
          ))}
        </select>
      </FormField>

      <FormField id="district" label={pick("জেলা", "District")} required error={errors.district?.message}>
        <select
          id="district"
          className={controlClass}
          disabled={!division}
          aria-invalid={Boolean(errors.district)}
          {...register("district", {
            onChange: () => setValue("upazila", ""),
          })}
        >
          <option value="">{pick("জেলা বেছে নিন", "Choose a district")}</option>
          {districts.map((d) => (
            <option key={d.name} value={d.name}>{d.name}</option>
          ))}
        </select>
      </FormField>

      <FormField id="upazila" label={pick("উপজেলা / থানা", "Upazila / Thana")} required error={errors.upazila?.message}>
        <select id="upazila" className={controlClass} disabled={!district} aria-invalid={Boolean(errors.upazila)} {...register("upazila")}>
          <option value="">{pick("উপজেলা / থানা বেছে নিন", "Choose an upazila / thana")}</option>
          {upazilas.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
      </FormField>

      <FormField id="addressLine" label={pick("সম্পূর্ণ ঠিকানা", "Full address")} required error={errors.addressLine?.message} className="sm:col-span-2" hint={pick("এলাকা, রাস্তা, বাড়ি ও ফ্ল্যাট নম্বর", "Area, road, house and flat number")}>
        <textarea id="addressLine" autoComplete="street-address" rows={3} className={`${controlClass} h-auto py-2`} aria-invalid={Boolean(errors.addressLine)} {...register("addressLine")} />
      </FormField>
    </div>
  );
}
